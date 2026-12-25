import { BuyPlans } from "@/components/billing/BuyPlans";
import { PaymentHistory } from "@/components/billing/PaymentHistory";
import { daysLeftLabel } from "@/components/billing/PlanBadge";
import { PlanCoin } from "@/components/billing/PlanCoin";
import { PaymentResult } from "@/components/billing/PaymentResult";
import { LocalTime } from "@/components/cms/LocalTime";
import { isPro } from "@/content/billing";
import { myPlan, paymentHistory, settleMine, type SettleResult } from "@/lib/billing-api";
import { returnedReference } from "@/lib/billing-return";
import { getCmsContext } from "@/lib/cms-data";
import { env } from "@/lib/env";
import { db } from "@/lib/db";
import { currentSettings } from "@/lib/plans";
import { pricedProducts, spendableRewards } from "@dosinex/shared";
import { buyTalentPass } from "./actions";
import "@/styles/billing.css";

export const metadata = { title: "Plan" };

type Props = { searchParams: Promise<{ reference?: string | string[] }> };

export default async function BillingPage({ searchParams }: Props) {
  const reference = returnedReference((await searchParams).reference);
  const { email, account, planTag } = await getCmsContext();

  // Coming back from Paystack: settle it now (the webhook may already have), but only a payment of this account.
  let result: SettleResult | null = null;
  if (reference) {
    result = await settleMine(email, reference);
  }

  const fresh = result?.state === "paid" ? { ...account, proUntil: result.until } : account;
  const pro = isPro(fresh);
  // The one read with the page is from before this payment settled.
  const tag = result?.state === "paid" ? await myPlan(email) : planTag;
  const claudeOn = Boolean(env().ANTHROPIC_API_KEY);
  const { items: history, paymentsOn } = await paymentHistory(email, 10);
  const settings = await currentSettings();
  const onSale = Object.values(pricedProducts(settings)).filter(
    (p) => p.audience === "talent" && settings.prices[p.id].onSale,
  );

  return (
    <main className="cms-content">
      <h1 className="cms-title">Plan</h1>
      {result && (
        <PaymentResult
          result={result}
          payment={history.find((p) => p.reference === reference)}
          base="/dashboard/billing"
        />
      )}

      <section className="cms-section" aria-labelledby="plan-now">
        <h2 id="plan-now">Your plan</h2>
        {pro ? (
          <div className="plan-now">
            {tag && <PlanCoin tier={tag.tier} left={tag.left} size={84} />}
            <div>
              <p className="plan-now-name">{!tag || tag.tier === "pro" ? "Pro" : `Pro ${tag.name}`}</p>
              {fresh.plan !== "pro" && fresh.proUntil && (
                <p>
                  {tag?.daysLeft !== undefined && `${daysLeftLabel(tag.daysLeft)}. `}Ends{" "}
                  <LocalTime iso={fresh.proUntil} format="datetime" />.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p>You are on the free plan. Your page, CV downloads and enquiries stay free, always.</p>
        )}
      </section>

      <section className="cms-section" aria-labelledby="plan-what">
        <h2 id="plan-what">What Pro adds</h2>
        <ul className="bill-compare">
          <li>
            <b>{settings.pro.savedCvs}</b> saved tailored CVs (free: {settings.free.savedCvs})
          </li>
          <li>
            {claudeOn ? (
              <>
                Tailoring written by <b>Claude</b>, up to {settings.pro.claudeRunsPerDay} a day (free: standard AI,{" "}
                {settings.free.aiRunsPerDay} a day)
              </>
            ) : (
              <>
                <b>{settings.pro.aiRunsPerDay}</b> AI tailorings a day (free: {settings.free.aiRunsPerDay})
              </>
            )}
          </li>
        </ul>
      </section>

      <section className="cms-section" aria-labelledby="plan-buy">
        <h2 id="plan-buy">{pro ? "Add more time" : "Get Pro"}</h2>
        <BuyPlans
          products={onSale}
          rewards={await spendableRewards(db(), email)}
          buyKey={crypto.randomUUID()}
          action={buyTalentPass}
          featured="talent_30"
          disabledReason={
            account.isDemo
              ? "This is a demo account, so nothing can be bought here."
              : paymentsOn && settings.features.payments
                ? undefined
                : "Payments are not switched on yet. Everything is free in the meantime."
          }
        />
      </section>

      {history.length > 0 && <PaymentHistory payments={history} base="/dashboard/billing" />}
    </main>
  );
}
