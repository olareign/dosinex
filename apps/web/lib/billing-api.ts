import "server-only";
import type { ProductId } from "@/content/billing";
import { recordActivity } from "./activity";
import { api, ApiError } from "./api";
import { PRODUCTS } from "@/content/billing";

/* Billing is served by the API (apps/api/src/billing): prices, Paystack and settling all happen there. */

export type PaymentStatus = "pending" | "paid" | "failed" | "review";
export type PaymentRecord = {
  reference: string;
  email: string;
  product: ProductId;
  amountKobo: number;
  currency: string;
  status: PaymentStatus;
  createdAt: string;
  settledAt?: string;
};

export type SettleResult =
  | { state: "paid"; until: string; product: ProductId; email?: string }
  | { state: "already"; status: "paid" | "failed" | "review"; product: ProductId }
  | { state: "failed"; product: ProductId }
  | { state: "pending"; product: ProductId }
  | { state: "review"; product: ProductId }
  | { state: "unknown" };

export type CheckoutResult = { ok: true; url: string } | { ok: false; reason: string; message: string };

/** Opens a Paystack checkout. Who is buying, and at what price, is decided by the API from the signed-in email. */
export async function checkout(email: string, product: unknown): Promise<CheckoutResult> {
  try {
    return await api<CheckoutResult>(email, "v1/me/billing/checkout", { method: "POST", body: { product } });
  } catch (err) {
    if (err instanceof ApiError)
      return { ok: false, reason: "API", message: "We couldn't reach the payment service. Try again in a minute." };
    throw err;
  }
}

export const paymentHistory = (email: string, limit = 10) =>
  api<{ items: PaymentRecord[]; paymentsOn: boolean }>(email, "v1/me/billing/payments", { query: { limit } });

/** Settles the person's own checkout after Paystack sends them back. Someone else's reference reads as unknown. */
export async function settleMine(email: string, reference: string): Promise<SettleResult> {
  let result: SettleResult;
  try {
    result = await api<SettleResult>(email, `v1/me/billing/payments/${encodeURIComponent(reference)}/settle`, {
      method: "POST",
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return { state: "unknown" };
    throw err;
  }
  if (result.state === "paid") await recordPaid(email, result.product);
  return result;
}

/** The activity log stays with the web app's Redis; recording never breaks the payment. */
export async function recordPaid(email: string, product: ProductId): Promise<void> {
  await recordActivity({ type: "payment", email, detail: `Paid for ${PRODUCTS[product].name}` });
}
