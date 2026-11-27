import { BuyPlans } from "@/components/billing/BuyPlans";
import { PaymentHistory } from "@/components/billing/PaymentHistory";
import { PaymentResult } from "@/components/billing/PaymentResult";
import { LocalTime } from "@/components/cms/LocalTime";
import { isPro, productsFor } from "@/content/billing";
import { MAX_TAILORED, MAX_TAILORED_PRO, PRO_GROQ_DAILY_RUNS, TAILOR_ENGINES } from "@/content/tailor";
import { settlePayment, type SettleResult } from "@/lib/billing";
import { getCmsContext } from "@/lib/cms-data";
import { env, paymentsEnabled } from "@/lib/env";
import { payments } from "@/lib/store";
import { buyTalentPass } from "./actions";
import "@/styles/billing.css";

export const metadata = { title: "Plan" };

type Props = { searchParams: Promise<{ reference?: string }> };

export default async function BillingPage({ searchParams }: Props) {
  const { reference } = await searchParams;
  const { email, account } = await getCmsContext();

  // Coming back from Paystack: settle it now (the webhook may already have), but only a payment of this account.
  let result: SettleResult | null = null;
  if (reference && reference.length <= 100) {
    const own = await payments().get(reference);
    result = own && own.email === email ? await settlePayment(reference) : { state: "unknown" };
  }

  const fresh = result?.state === "paid" ? { ...account, proUntil: result.until } : account;
  const pro = isPro(fresh);
  const claudeOn = Boolean(env().ANTHROPIC_API_KEY);
  const history = await payments().listFor(email, 10);

  return (
    <main className="cms-content">
      <h1 className="cms-title">Plan</h1>
      {result && <PaymentResult result={result} />}

      <section className="cms-section" aria-labelledby="plan-now">
        <h2 id="plan-now">Your plan</h2>
        {fresh.plan === "pro" ? (
          <p>You are on Pro.</p>
        ) : pro && fresh.proUntil ? (
          <p>
            Pro until <LocalTime iso={fresh.proUntil} format="datetime" />.
          </p>
        ) : (
          <p>You are on the free plan. Your page, CV downloads and enquiries stay free, always.</p>
        )}
      </section>

      <section className="cms-section" aria-labelledby="plan-what">
        <h2 id="plan-what">What Pro adds</h2>
        <ul className="bill-compare">
          <li>
            <b>{MAX_TAILORED_PRO}</b> saved tailored CVs (free: {MAX_TAILORED})
          </li>
          <li>
            {claudeOn ? (
              <>
                Tailoring written by <b>Claude</b>, up to {TAILOR_ENGINES.claude.dailyRuns} a day (free: standard AI,{" "}
                {TAILOR_ENGINES.groq.dailyRuns} a day)
              </>
            ) : (
              <>
                <b>{PRO_GROQ_DAILY_RUNS}</b> AI tailorings a day (free: {TAILOR_ENGINES.groq.dailyRuns})
              </>
            )}
          </li>
        </ul>
      </section>

      <section className="cms-section" aria-labelledby="plan-buy">
        <h2 id="plan-buy">{pro ? "Add more time" : "Get Pro"}</h2>
        <BuyPlans
          products={productsFor("talent")}
          action={buyTalentPass}
          featured="talent_30"
          disabledReason={
            account.isDemo
              ? "This is a demo account, so nothing can be bought here."
              : paymentsEnabled()
                ? undefined
                : "Payments are not switched on yet. Everything is free in the meantime."
          }
        />
      </section>

      {history.length > 0 && <PaymentHistory payments={history} />}
    </main>
  );
}
