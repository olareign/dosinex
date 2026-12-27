import type { PaymentStatus } from "@dosinex/recall";

/** Where a payment is, in the words every page uses. */
export const PAYMENT: Record<PaymentStatus, { label: string; tone: string; means: string }> = {
  paid: { label: "Paid", tone: "okc", means: "We received this payment and your pass started." },
  pending: {
    label: "Not confirmed",
    tone: "warnc",
    means:
      "The payment is not finished, or the bank has not told us yet. Once it is confirmed, your pass starts by itself.",
  },
  review: {
    label: "Being checked",
    tone: "warnc",
    means: "We received an amount that does not match the price. We are looking at it.",
  },
  failed: {
    label: "Not completed",
    tone: "plain",
    means: "This payment was not finished, so no pass was started. If money did leave your account, check again.",
  },
};
