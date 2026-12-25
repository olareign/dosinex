import { BuyPlans } from "@/components/billing/BuyPlans";
import { PaymentHistory } from "@/components/billing/PaymentHistory";
import { PaymentResult } from "@/components/billing/PaymentResult";
import { LocalTime } from "@/components/cms/LocalTime";
import { recruiterAccess } from "@/content/billing";
import { paymentHistory, settleMine, type SettleResult } from "@/lib/billing-api";
import { returnedReference } from "@/lib/billing-return";
import { getRecruitContext } from "@/lib/recruit-context";
import { allowanceWindow } from "@/content/assessments";
import { hiring } from "@/lib/store";
import { candidateAllowance, currentSettings } from "@/lib/plans";
import { pricedProducts } from "@dosinex/shared";
import { buyRecruiterPlan } from "../actions";
import "@/styles/billing.css";

export const metadata = { title: "Plan" };

type Props = { searchParams: Promise<{ reference?: string | string[] }> };

export default async function RecruiterBillingPage({ searchParams }: Props) {
  const reference = returnedReference((await searchParams).reference);
  const { email, recruiter } = await getRecruitContext();

  let result: SettleResult | null = null;
  if (reference) {
    result = await settleMine(email, reference);
  }
  const access = recruiterAccess(result?.state === "paid" ? { ...recruiter, paidUntil: result.until } : recruiter);
  const { items: history, paymentsOn } = await paymentHistory(email, 10);
  const settings = await currentSettings();
  const onSale = Object.values(pricedProducts(settings)).filter(
    (p) => p.audience === "recruiter" && settings.prices[p.id].onSale,
  );
  const w = allowanceWindow(recruiter, new Date(), candidateAllowance(settings));
  const used = await hiring().invitesSince(email, w.from);
  const pct = Math.min(100, Math.round((used / Math.max(1, w.limit)) * 100));

  return (
    <main className="rc-page">
      <div className="hr-head">
        <div>
          <h1>Plan and billing</h1>
          <p>What you are on, what is left this month, and your receipts.</p>
        </div>
      </div>
      {result && (
        <PaymentResult
          result={result}
          payment={history.find((p) => p.reference === reference)}
          base="/recruit/billing"
        />
      )}
      <section className="rc-block" aria-labelledby="use-h">
        <h2 id="use-h">{w.resetsAt ? "This month" : "Your trial"}</h2>
        <div className="hr-row" style={{ justifyContent: "space-between" }}>
          <b>Assessment candidates</b>
          <span className="hr-muted">
            {used} of {w.limit} used
          </span>
        </div>
        <div className="hr-prog" role="img" aria-label={`${used} of ${w.limit} used`}>
          <i
            style={{
              width: `${pct}%`,
              background: pct >= 100 ? "#b42318" : pct >= 80 ? "#d97706" : undefined,
            }}
          />
        </div>
        <p className="rc-dim">
          {w.resetsAt ? (
            <>
              Resets <LocalTime iso={w.resetsAt.toISOString()} format="date" />.{" "}
            </>
          ) : null}
          Limits only stop new sends. Nothing you have is ever locked or deleted.
        </p>
      </section>
      <section className="rc-block">
        <h2>Your access</h2>
        <p>
          {access.active ? (
            <>
              {access.reason === "trial" ? "Free trial" : "Paid"} until{" "}
              <LocalTime iso={access.until} format="datetime" />.
            </>
          ) : (
            <>
              Ended <LocalTime iso={access.until} format="date" />. Your roles, people and notes are kept.
            </>
          )}
        </p>
        <p className="rc-dim">
          Search professionals who chose to be found, add them to roles, send assessments and message them directly.
        </p>
      </section>
      <section className="rc-block">
        <h2>{access.active ? "Add a month" : "Keep searching"}</h2>
        <BuyPlans
          products={onSale}
          buyKey={crypto.randomUUID()}
          action={buyRecruiterPlan}
          featured="recruiter_30"
          disabledReason={
            recruiter.isDemo
              ? "This is a demo account, so nothing can be bought here."
              : paymentsOn && settings.features.payments
                ? undefined
                : "Payments are not switched on yet."
          }
        />
        <p className="rc-dim">Need several recruiters on one account? Email us for a team plan.</p>
      </section>
      {history.length > 0 && <PaymentHistory payments={history} base="/recruit/billing" />}
    </main>
  );
}
