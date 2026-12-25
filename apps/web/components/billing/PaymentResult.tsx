import type { PaymentRecord, SettleResult } from "@/lib/billing-api";
import { CountPurchase } from "@/components/consent/CountPurchase";
import { PRODUCTS } from "@/content/billing";
import { LocalTime } from "@/components/cms/LocalTime";
import Link from "next/link";
import { RefreshOnce } from "./RefreshOnce";

/** What happened to the checkout the person has just come back from. `payment` is its record, once there is one. */
export function PaymentResult({
  result,
  payment,
  base,
}: {
  result: SettleResult;
  payment?: PaymentRecord;
  /** The Plan page, which receipts live under. */
  base: string;
}) {
  return (
    <>
      {payment?.status === "paid" && (
        <CountPurchase reference={payment.reference} amountKobo={payment.amountKobo} item={payment.product} />
      )}
      {result.state === "paid" && <RefreshOnce />}
      <Outcome result={result} receipt={payment?.status === "paid" ? `${base}/${payment.reference}` : undefined} />
    </>
  );
}

/** In words they can act on. */
function Outcome({ result, receipt }: { result: SettleResult; receipt?: string }) {
  const link = receipt && <Link href={receipt}>See your receipt</Link>;
  switch (result.state) {
    case "paid":
      return (
        <p className="cms-notice bill-ok" role="status">
          Payment received. {PRODUCTS[result.product].name} is active until{" "}
          <LocalTime iso={result.until} format="date" />. {link}
        </p>
      );
    case "already":
      return result.status === "paid" ? (
        <p className="cms-notice bill-ok" role="status">
          Payment received. {PRODUCTS[result.product].name} is on your account. {link}
        </p>
      ) : result.status === "failed" ? (
        <p className="sp-alert" role="alert">
          That payment did not go through, and nothing was charged. You can try again below.
        </p>
      ) : (
        <ReviewNotice />
      );
    case "failed":
      return (
        <p className="sp-alert" role="alert">
          The payment did not go through, and nothing was charged. You can try again below.
        </p>
      );
    case "pending":
      return (
        <p className="cms-notice" role="status">
          We&apos;re still waiting for Paystack to confirm this payment. It usually takes a minute: refresh this page.
          If money left your account, your plan will start as soon as Paystack confirms it.
        </p>
      );
    case "review":
      return <ReviewNotice />;
    case "unknown":
      return (
        <p className="sp-alert" role="alert">
          We could not find that payment. If you were charged, contact support with the reference from your Paystack
          receipt.
        </p>
      );
  }
}

function ReviewNotice() {
  return (
    <p className="sp-alert" role="alert">
      Paystack reported a different amount for this payment, so we have held it for a person to check. We will sort it
      out by email; you will not be charged twice.
    </p>
  );
}
