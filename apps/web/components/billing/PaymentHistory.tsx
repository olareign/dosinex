import { ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { formatNaira, PRODUCTS, tierOf } from "@/content/billing";
import type { PaymentRecord } from "@/lib/billing-api";
import { PlanCoin } from "./PlanCoin";

const STATUS: Record<PaymentRecord["status"], string> = {
  pending: "Waiting for Paystack",
  paid: "Paid",
  failed: "Not completed",
  review: "Being checked",
};

/** The account's recent payments, newest first. A paid one opens its receipt; one still in doubt shows its reference. */
export function PaymentHistory({ payments, base }: { payments: PaymentRecord[]; base: string }) {
  return (
    <section className="cms-section" aria-labelledby="plan-history">
      <h2 id="plan-history">Payments</h2>
      <ul className="bill-history">
        {payments.map((p) => {
          const tier = tierOf(p.product);
          const { name, days } = PRODUCTS[p.product];
          const row = (
            <>
              <span className="bill-history-icon">
                {tier ? <PlanCoin tier={tier} size={40} /> : <ReceiptText size={20} aria-hidden="true" />}
              </span>
              <span className="bill-history-what">
                <b>{name}</b>
                <span className="bill-meta">
                  {days} days, <LocalTime iso={p.createdAt} format="date" />
                </span>
                {(p.status === "pending" || p.status === "review") && (
                  <span className="bill-meta bill-ref">Quote this if you write to us: {p.reference}</span>
                )}
              </span>
              <span className="bill-history-paid">
                <b>{formatNaira(p.amountKobo)}</b>
                <span className={`bill-status bill-status--${p.status}`}>{STATUS[p.status]}</span>
              </span>
            </>
          );
          return (
            <li key={p.reference}>
              {p.status === "paid" ? (
                <Link
                  className="bill-history-row"
                  href={`${base}/${p.reference}`}
                  aria-label={`Receipt for ${name}, ${formatNaira(p.amountKobo)}`}
                >
                  {row}
                  <span className="bill-history-go">
                    <span>Receipt</span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </span>
                </Link>
              ) : (
                <div className="bill-history-row">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
