import { type PassReceipt, passName, sayTime } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckPayment, PaymentChip, PrintReceipt } from "@/components/payment";
import { Logo } from "@/components/shell";
import { Moment } from "@/components/ui";
import { say } from "@/lib/money";
import { PAYMENT } from "@/lib/payment";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Payment" };

export default async function ReceiptPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const [me, p] = await Promise.all([
    requirePerson(),
    load<PassReceipt>(`/v1/plan/payments/${encodeURIComponent(reference)}`),
  ]);
  const paid = p.status === "paid";
  const rows: [string, React.ReactNode][] = [
    ...(p.receiptNo ? [["Receipt number", p.receiptNo] as [string, string]] : []),
    ["Pass", passName(p.days)],
    [
      "Includes",
      `${sayTime(p.liveSeconds)} of live help and ${p.practices} ${p.practices === 1 ? "practice" : "practices"}`,
    ],
    ["Started paying", <Moment key="a" at={p.createdAt} />],
    ...(p.paidAt ? [["Paid", <Moment key="b" at={p.paidAt} />] as [string, React.ReactNode]] : []),
    ...(p.endsAt ? [["Pass ends", <Moment key="c" at={p.endsAt} />] as [string, React.ReactNode]] : []),
    [paid ? "Paid by" : "Account", p.name ? `${p.name}, ${p.email}` : p.email],
    [paid ? "Paid with" : "Paying with", "Paystack, in naira"],
    ["Reference", p.reference],
  ];
  return (
    <>
      <div className="head off-paper">
        <p className="small">
          <Link href="/plan/payments">Back to payments</Link>
        </p>
        <h1>{paid ? "Receipt" : "Payment"}</h1>
      </div>
      <article className="card stack receipt" aria-label={paid ? "Receipt" : "Payment"}>
        <div className="row">
          <Logo />
          <PaymentChip status={p.status} />
        </div>
        <div className="stack tight">
          <p className="total">{say("ngn", p.amountKobo)}</p>
          <p className="mut">{PAYMENT[p.status].means}</p>
        </div>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="btns off-paper">
          {paid ? <PrintReceipt /> : !me.isDemo && p.status !== "review" && <CheckPayment reference={p.reference} />}
          <Link className="btn" href="/plan">
            {paid ? "Open My pass" : "See passes"}
          </Link>
        </div>
      </article>
    </>
  );
}
