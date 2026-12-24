import { env } from "@/lib/env";
import { recordPaid } from "@/lib/billing-api";
import { settleRecallPass } from "@/lib/recall-paid";
import { PRODUCT_IDS, type ProductId } from "@/content/billing";

/*
 * Paystack's webhook (the URL set in the Paystack dashboard stays on dosinex.com). This route only forwards the exact
 * bytes and the signature to the API, which checks the signature over those bytes and settles. The API's status is
 * passed back, so Paystack retries exactly when the API asks it to (503 while a payment is still unconfirmed).
 */

const MAX_BODY = 64 * 1024;

export async function POST(request: Request): Promise<Response> {
  const { API_URL } = env();
  if (!API_URL) return new Response(null, { status: 503 });
  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BODY) return new Response(null, { status: 413 });

  let res: Response;
  try {
    res = await fetch(new URL("v1/billing/paystack-webhook", API_URL.endsWith("/") ? API_URL : `${API_URL}/`), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-paystack-signature": request.headers.get("x-paystack-signature") ?? "",
      },
      body: raw,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    // The API is asleep or down: ask Paystack to send it again later.
    return new Response(null, { status: 503 });
  }
  if (res.ok) {
    const result = (await res.json().catch(() => null)) as {
      state?: string;
      email?: string;
      product?: string;
      reference?: string;
    } | null;
    // Recall is its own product with its own records. Until it has an answer, Paystack is asked to send this again.
    if (result?.state === "recall")
      return new Response(null, { status: (await settleRecallPass(result.reference ?? "")) ? 200 : 503 });
    if (result?.state === "paid" && result.email && PRODUCT_IDS.includes(result.product as ProductId))
      await recordPaid(result.email, result.product as ProductId);
  }
  return new Response(null, { status: res.status });
}
