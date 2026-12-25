import { ArrowLeft, Check, Download } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { LocalTime } from "@/components/cms/LocalTime";
import { formatNaira, PRODUCTS, receiptLabel, tierOf } from "@/content/billing";
import type { Receipt } from "@/lib/billing-api";
import { PlanCoin } from "./PlanCoin";

/** One payment as a receipt: what was bought, the days it covers, and what was paid. The PDF says the same. */
export function ReceiptView({ receipt, name, back }: { receipt: Receipt; name: string; back: string }) {
  const { payment: p, from, until } = receipt;
  const product = PRODUCTS[p.product];
  const tier = tierOf(p.product);
  const off = p.discountKobo ?? 0;
  return (
    <>
      <div className="rcpt-bar">
        <Link href={back} className="sp-btn sp-btn--ghost">
          <ArrowLeft size={16} aria-hidden="true" /> Plan
        </Link>
        <a href={`/api/receipts/${p.reference}`} className="sp-btn sp-btn--primary" download>
          <Download size={16} aria-hidden="true" /> Download PDF
        </a>
      </div>
      <article className="rcpt" aria-label="Receipt">
        <header className="rcpt-head">
          <Logo height={24} />
          <div>
            <h1>Receipt</h1>
            {p.receiptNo && <p className="rcpt-no">{receiptLabel(p.receiptNo)}</p>}
          </div>
        </header>
        <div className="rcpt-total">
          <span className="rcpt-paid">
            <Check size={14} strokeWidth={3} aria-hidden="true" /> Paid
          </span>
          <b>{formatNaira(p.amountKobo)}</b>
          <span className="bill-meta">
            <LocalTime iso={p.settledAt ?? p.createdAt} format="datetime" />
          </span>
        </div>
        <div className="rcpt-item">
          {tier && <PlanCoin tier={tier} size={48} />}
          <div>
            <b>{product.name}</b>
            <span className="bill-meta">
              <LocalTime iso={from} format="date" /> to <LocalTime iso={until} format="date" /> ({product.days} days)
            </span>
          </div>
          <b className="rcpt-num">{formatNaira(p.amountKobo + off)}</b>
        </div>
        <dl className="rcpt-lines">
          {off > 0 && (
            <div>
              <dt>Referral reward</dt>
              <dd className="rcpt-num">-{formatNaira(off)}</dd>
            </div>
          )}
          <div className="rcpt-sum">
            <dt>Total paid</dt>
            <dd className="rcpt-num">{formatNaira(p.amountKobo)}</dd>
          </div>
          <div>
            <dt>Paid by</dt>
            <dd>
              {name}
              <br />
              {p.email}
            </dd>
          </div>
          <div>
            <dt>Paid through</dt>
            <dd>Paystack</dd>
          </div>
          <div>
            <dt>Paystack reference</dt>
            <dd className="bill-ref">{p.reference}</dd>
          </div>
        </dl>
        <p className="bill-fine">One payment for one plan. It does not renew by itself.</p>
      </article>
    </>
  );
}
