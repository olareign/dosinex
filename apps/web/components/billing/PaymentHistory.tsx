import { LocalTime } from "@/components/cms/LocalTime";
import { formatNaira, PRODUCTS } from "@/content/billing";
import type { PaymentRecord } from "@/lib/store/payments";

const STATUS: Record<PaymentRecord["status"], string> = {
  pending: "Waiting for Paystack",
  paid: "Paid",
  failed: "Not completed",
  review: "Held for checking",
};

/** The account's recent checkouts, newest first, with the Paystack reference to quote to support. */
export function PaymentHistory({ payments }: { payments: PaymentRecord[] }) {
  return (
    <section className="cms-section" aria-labelledby="plan-history">
      <h2 id="plan-history">Payments</h2>
      <ul className="bill-history">
        {payments.map((p) => (
          <li key={p.reference}>
            <span>
              <b>{PRODUCTS[p.product].name}</b> · {formatNaira(p.amountKobo)}
            </span>
            <span className={`bill-status bill-status--${p.status}`}>{STATUS[p.status]}</span>
            <span className="bill-meta">
              <LocalTime iso={p.createdAt} format="datetime" /> · <code>{p.reference}</code>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
