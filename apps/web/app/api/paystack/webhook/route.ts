import { settlePayment } from "@/lib/billing";
import { env } from "@/lib/env";
import { ChargeSuccess, isValidSignature } from "@/lib/paystack";

/*
 * Paystack's webhook. The signature is checked over the exact bytes received, before anything is parsed. We then do
 * not trust the event's own amount or status: `settlePayment` asks Paystack directly. Any signed event is answered 200
 * so Paystack does not retry what we already handled; an unsigned one is refused.
 */

const MAX_BODY = 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  const secret = env().PAYSTACK_SECRET_KEY;
  if (!secret) return new Response(null, { status: 503 });

  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 });
  if (!isValidSignature(secret, raw, request.headers.get("x-paystack-signature"))) {
    return new Response(null, { status: 401 });
  }

  let event: unknown;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const charge = ChargeSuccess.safeParse(event);
  if (charge.success) {
    const result = await settlePayment(charge.data.data.reference);
    // Still pending means Paystack's verify call did not answer: ask Paystack to send the event again later.
    if (result.state === "pending") return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}
