import "server-only";
import type { PlanTag, ProductId } from "@/content/billing";
import { recordActivity } from "./activity";
import { api, ApiError } from "./api";
import { sendPaidNotices } from "./billing-notices";
import { PRODUCTS } from "@/content/billing";

/* Billing is served by the API (apps/api/src/billing): prices, Paystack and settling all happen there. */

export type PaymentStatus = "pending" | "paid" | "failed" | "review";
export type PaymentRecord = {
  reference: string;
  email: string;
  product: ProductId;
  amountKobo: number;
  /** What referral rewards took off. */
  discountKobo?: number;
  currency: string;
  status: PaymentStatus;
  createdAt: string;
  settledAt?: string;
  receiptNo?: number;
};

export type Receipt = { payment: PaymentRecord; from: string; until: string };

export type SettleResult =
  | { state: "paid"; until: string; product: ProductId; email?: string }
  | { state: "already"; status: "paid" | "failed" | "review"; product: ProductId }
  | { state: "failed"; product: ProductId }
  | { state: "pending"; product: ProductId }
  | { state: "review"; product: ProductId }
  | { state: "unknown" };

export type CheckoutResult = { ok: true; url: string } | { ok: false; reason: string; message: string };

/** The key the buy form sent, if it is a usable one; without it the request simply gets a key of its own. */
export function buyKey(form: FormData): string | undefined {
  const key = String(form.get("key") ?? "");
  return /^[A-Za-z0-9_-]{16,100}$/.test(key) ? key : undefined;
}

/** Opens a Paystack checkout. Who is buying, and at what price, is decided by the API from the signed-in email. */
export async function checkout(email: string, product: unknown, key?: string): Promise<CheckoutResult> {
  try {
    return await api<CheckoutResult>(email, "v1/me/billing/checkout", {
      method: "POST",
      body: { product },
      idempotencyKey: key,
    });
  } catch (err) {
    if (err instanceof ApiError)
      return { ok: false, reason: "API", message: "We couldn't reach the payment service. Try again in a minute." };
    throw err;
  }
}

export const paymentHistory = (email: string, limit = 10) =>
  api<{ items: PaymentRecord[]; paymentsOn: boolean }>(email, "v1/me/billing/payments", { query: { limit } });

/** The tag for the plan the person is on now, or null. */
export const myPlan = async (email: string) => (await api<{ tag: PlanTag | null }>(email, "v1/me/billing/plan")).tag;

/** The person's own paid payment as a receipt, or null. */
export async function myReceipt(email: string, reference: string): Promise<Receipt | null> {
  try {
    return await api<Receipt>(email, `v1/me/billing/payments/${encodeURIComponent(reference)}/receipt`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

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

/** The activity log stays with the web app's Redis. Neither recording nor telling the Owners breaks the payment. */
export async function recordPaid(email: string, product: ProductId): Promise<void> {
  await recordActivity({ type: "payment", email, detail: `Paid for ${PRODUCTS[product].name}` });
  await sendPaidNotices().catch((err: unknown) =>
    console.error("[billing] paid notices failed:", err instanceof Error ? err.message : err),
  );
}
