import "server-only";
import { newReference, PRODUCTS, ProductId, type Audience } from "@/content/billing";
import { recordActivity } from "./activity";
import { env, publicSiteUrl } from "./env";
import { initializeTransaction, PaystackError, verifyTransaction, type PaystackDeps } from "./paystack";
import { payments } from "./store";

/*
 * Buying a pass. The account is only ever extended after we have asked Paystack ourselves and it said: success, in
 * naira, for exactly the amount we asked for. The return page and the webhook both call `settlePayment`; whichever
 * arrives first settles it, the other finds it already settled.
 */

export type CheckoutResult =
  { ok: true; url: string } | { ok: false; reason: "OFF" | "DEMO" | "WRONG_PRODUCT" | "PROVIDER"; message: string };

export async function startCheckout(
  args: { email: string; audience: Audience; product: unknown; isDemo: boolean; returnPath: string; now?: Date },
  deps: PaystackDeps = {},
): Promise<CheckoutResult> {
  const secret = env().PAYSTACK_SECRET_KEY;
  if (!secret) return { ok: false, reason: "OFF", message: "Payments are not switched on yet." };
  if (args.isDemo) return { ok: false, reason: "DEMO", message: "This is a demo account, so nothing can be bought." };
  const product = ProductId.safeParse(args.product);
  if (!product.success || PRODUCTS[product.data].audience !== args.audience) {
    return { ok: false, reason: "WRONG_PRODUCT", message: "Choose one of the plans on this page." };
  }

  const reference = newReference();
  const record = await payments().create({
    reference,
    email: args.email,
    product: product.data,
    now: args.now ?? new Date(),
  });
  const callback = new URL(args.returnPath, publicSiteUrl());
  callback.searchParams.set("reference", reference);
  try {
    const url = await initializeTransaction(
      secret,
      {
        email: record.email,
        amountKobo: record.amountKobo,
        reference,
        callbackUrl: callback.toString(),
        metadata: { product: record.product },
      },
      deps,
    );
    return { ok: true, url };
  } catch (err) {
    console.error("[billing] checkout could not start:", err instanceof Error ? err.message : err);
    // An unconfirmed start leaves the row pending: if Paystack did take money later, the webhook still settles it.
    if (err instanceof PaystackError && err.kind === "rejected")
      await payments().close(reference, "failed", new Date());
    return { ok: false, reason: "PROVIDER", message: "We couldn't open the payment page. Try again in a minute." };
  }
}

export type SettleResult =
  | { state: "paid"; until: string; product: ProductId }
  | { state: "already"; status: "paid" | "failed" | "review"; product: ProductId }
  | { state: "failed"; product: ProductId }
  | { state: "pending"; product: ProductId }
  | { state: "review"; product: ProductId }
  | { state: "unknown" };

/** Settles one checkout from Paystack's own answer. Safe to call any number of times, from anywhere, at once. */
export async function settlePayment(
  reference: string,
  deps: PaystackDeps & { now?: () => Date } = {},
): Promise<SettleResult> {
  const now = deps.now ?? (() => new Date());
  const payment = await payments().get(reference);
  if (!payment) return { state: "unknown" };
  if (payment.status !== "pending") return { state: "already", status: payment.status, product: payment.product };

  const secret = env().PAYSTACK_SECRET_KEY;
  if (!secret) return { state: "pending", product: payment.product };

  let verified;
  try {
    verified = await verifyTransaction(secret, reference, deps);
  } catch (err) {
    // Not knowing is not a decline: leave it pending, the next call (or the webhook) asks again.
    console.error("[billing] verify failed:", err instanceof Error ? err.message : err);
    return { state: "pending", product: payment.product };
  }

  if (verified.status === "failed" || verified.status === "abandoned") {
    await payments().close(reference, "failed", now());
    return { state: "failed", product: payment.product };
  }
  if (verified.status !== "success") return { state: "pending", product: payment.product };

  if (
    verified.reference !== reference ||
    verified.currency !== payment.currency ||
    verified.amountKobo !== payment.amountKobo
  ) {
    await payments().close(reference, "review", now());
    console.error(`[billing] ${reference} paid a different amount or currency; needs review`);
    return { state: "review", product: payment.product };
  }

  const until = await payments().settle({ reference, providerId: verified.providerId, now: now() });
  if (!until) {
    const latest = await payments().get(reference);
    return latest && latest.status !== "pending"
      ? { state: "already", status: latest.status, product: payment.product }
      : { state: "pending", product: payment.product };
  }
  await recordActivity({ type: "payment", email: payment.email, detail: `Paid for ${PRODUCTS[payment.product].name}` });
  return { state: "paid", until, product: payment.product };
}
