import { BuyPlans } from "@/components/billing/BuyPlans";
import { PaymentHistory } from "@/components/billing/PaymentHistory";
import { PaymentResult } from "@/components/billing/PaymentResult";
import { LocalTime } from "@/components/cms/LocalTime";
import { productsFor, recruiterAccess } from "@/content/billing";
import { settlePayment, type SettleResult } from "@/lib/billing";
import { paymentsEnabled } from "@/lib/env";
import { getRecruitContext } from "@/lib/recruit-context";
import { payments } from "@/lib/store";
import { buyRecruiterPlan } from "../actions";
import "@/styles/billing.css";

export const metadata = { title: "Plan" };

type Props = { searchParams: Promise<{ reference?: string }> };

export default async function RecruiterBillingPage({ searchParams }: Props) {
  const { reference } = await searchParams;
  const { email, recruiter } = await getRecruitContext();

  let result: SettleResult | null = null;
  if (reference && reference.length <= 100) {
    const own = await payments().get(reference);
    result = own && own.email === email ? await settlePayment(reference) : { state: "unknown" };
  }
  const access = recruiterAccess(result?.state === "paid" ? { ...recruiter, paidUntil: result.until } : recruiter);
  const history = await payments().listFor(email, 10);

  return (
    <main className="rc-page">
      <h1 className="rc-title">Plan</h1>
      {result && <PaymentResult result={result} />}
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
              Ended <LocalTime iso={access.until} format="date" />. Your shortlist is kept.
            </>
          )}
        </p>
        <p className="rc-dim">
          Search professionals who chose to be found, read summaries against your search, shortlist and compare, and
          message them directly.
        </p>
      </section>
      <section className="rc-block">
        <h2>{access.active ? "Add a month" : "Keep searching"}</h2>
        <BuyPlans
          products={productsFor("recruiter")}
          action={buyRecruiterPlan}
          featured="recruiter_30"
          disabledReason={
            recruiter.isDemo
              ? "This is a demo account, so nothing can be bought here."
              : paymentsEnabled()
                ? undefined
                : "Payments are not switched on yet."
          }
        />
        <p className="rc-dim">Need several recruiters on one account? Email us for a team plan.</p>
      </section>
      {history.length > 0 && <PaymentHistory payments={history} />}
    </main>
  );
}
