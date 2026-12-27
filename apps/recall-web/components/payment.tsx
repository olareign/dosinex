"use client";

import { type PassPayment, passName, type PaymentStatus } from "@dosinex/recall";
import { ChevronRight, Printer, RefreshCw } from "lucide-react";
import Link from "next/link";
import { settlePass } from "@/lib/actions";
import { say } from "@/lib/money";
import { PAYMENT } from "@/lib/payment";
import { useFeedback } from "./feedback";
import { Day, Spinner, useJob } from "./ui";
import "./payment.css";

export const PaymentChip = ({ status }: { status: PaymentStatus }) => (
  <span className={`chip ${PAYMENT[status].tone}`}>{PAYMENT[status].label}</span>
);

export const PaymentRows = ({ payments }: { payments: PassPayment[] }) => (
  <ul className="rows pays">
    {payments.map((p) => (
      <li key={p.reference}>
        <Link href={`/plan/payments/${p.reference}`}>
          <div>
            <h3>{passName(p.days)}</h3>
            <span className="mut small">
              <Day at={p.createdAt} />
            </span>
          </div>
          <span className="amount">{say("ngn", p.amountKobo)}</span>
          <PaymentChip status={p.status} />
          <ChevronRight size={18} aria-hidden />
        </Link>
      </li>
    ))}
  </ul>
);

/** Asks Paystack now. The page then shows what it said. */
export function CheckPayment({ reference }: { reference: string }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  return (
    <button
      type="button"
      className="btn primary"
      disabled={busy}
      onClick={() =>
        run(
          () => settlePass(reference),
          ({ state }) =>
            toast(
              {
                paid: "Paid. Your pass has started.",
                pending: "Not confirmed yet. Try again in a few minutes.",
                review: "We are checking this payment.",
                failed: "Paystack says this was not paid.",
              }[state],
              state === "failed",
            ),
        )
      }
    >
      {busy ? <Spinner /> : <RefreshCw size={17} aria-hidden />}
      {busy ? "Checking" : "Check this payment"}
    </button>
  );
}
export const PrintReceipt = () => (
  <button type="button" className="btn" onClick={() => print()}>
    <Printer size={17} aria-hidden /> Print or save as PDF
  </button>
);
