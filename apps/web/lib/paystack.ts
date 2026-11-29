import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/*
 * The two Paystack calls we need (start a checkout, verify a transaction) and the webhook signature check. Plain
 * `fetch`: one request shape each. Responses are parsed strictly; anything unexpected is a failure, never a success.
 * Docs: https://paystack.com/docs/api/transaction/ and https://paystack.com/docs/payments/webhooks/
 */

const API = "https://api.paystack.co";
const TIMEOUT_MS = 20_000;

export class PaystackError extends Error {
  constructor(
    message: string,
    /** "unconfirmed": the call timed out or the server failed, so we do not know what happened. */
    readonly kind: "rejected" | "unconfirmed",
  ) {
    super(message);
    this.name = "PaystackError";
  }
}

export type PaystackDeps = { fetch?: typeof fetch };

async function call(secret: string, path: string, init: RequestInit, deps: PaystackDeps): Promise<unknown> {
  const send = deps.fetch ?? fetch;
  let response: Response;
  try {
    response = await send(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new PaystackError("Paystack did not answer", "unconfirmed");
  }
  if (response.status >= 500) throw new PaystackError(`Paystack server error ${response.status}`, "unconfirmed");
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ message: z.string() }).safeParse(body);
    throw new PaystackError(
      message.success ? message.data.message : `Paystack refused (${response.status})`,
      "rejected",
    );
  }
  return body;
}

const InitResponse = z.object({
  status: z.literal(true),
  data: z.object({ authorization_url: z.url(), reference: z.string() }),
});

/** Starts a checkout and returns the Paystack page to send the person to. */
export async function initializeTransaction(
  secret: string,
  args: { email: string; amountKobo: number; reference: string; callbackUrl: string; metadata: Record<string, string> },
  deps: PaystackDeps = {},
): Promise<string> {
  const body = await call(
    secret,
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: args.email,
        amount: args.amountKobo,
        currency: "NGN",
        reference: args.reference,
        callback_url: args.callbackUrl,
        metadata: args.metadata,
      }),
    },
    deps,
  );
  const parsed = InitResponse.safeParse(body);
  if (!parsed.success || parsed.data.data.reference !== args.reference) {
    throw new PaystackError("Unexpected answer from Paystack", "unconfirmed");
  }
  return parsed.data.data.authorization_url;
}

export type Verification = {
  /** Only "success" means the money was taken. */
  status: "success" | "failed" | "abandoned" | "other";
  amountKobo: number;
  currency: string;
  reference: string;
  providerId: string;
};

const VerifyResponse = z.object({
  status: z.literal(true),
  data: z.object({
    status: z.string(),
    amount: z.number().int(),
    currency: z.string(),
    reference: z.string(),
    id: z.union([z.number(), z.string()]),
  }),
});

/** Asks Paystack what happened to a transaction. Statuses other than exactly "success" are never treated as paid. */
export async function verifyTransaction(
  secret: string,
  reference: string,
  deps: PaystackDeps = {},
): Promise<Verification> {
  const body = await call(secret, `/transaction/verify/${encodeURIComponent(reference)}`, { method: "GET" }, deps);
  const parsed = VerifyResponse.safeParse(body);
  if (!parsed.success) throw new PaystackError("Unexpected answer from Paystack", "unconfirmed");
  const d = parsed.data.data;
  const status = d.status === "success" || d.status === "failed" || d.status === "abandoned" ? d.status : "other";
  return { status, amountKobo: d.amount, currency: d.currency, reference: d.reference, providerId: String(d.id) };
}

/** Paystack signs each webhook with HMAC-SHA512 of the exact raw body, keyed by the secret key. */
export function isValidSignature(secret: string, rawBody: string, signature: string | null): boolean {
  if (!signature || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(rawBody, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

/** The only webhook event we act on; everything else is acknowledged and ignored. */
export const ChargeSuccess = z.object({
  event: z.literal("charge.success"),
  data: z.object({ reference: z.string().min(1).max(100) }),
});
