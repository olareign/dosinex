import Link from "next/link";
import { PlanCoin } from "@/components/billing/PlanCoin";
import { formatNaira, TIER_NAMES, tierOf, type PlanTier } from "@/content/billing";
import { shownPlans } from "@/lib/plans";
import { PlanSwitch } from "./PlanSwitch";

function Ticks({ points }: { points: string[] }) {
  return (
    <ul className="hm-plan-points">
      {points.map((point) => (
        <li key={point} className="hm-tick">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            aria-hidden="true"
          >
            <path d="m5 12 5 5L20 7" />
          </svg>
          <span>{point}</span>
        </li>
      ))}
    </ul>
  );
}

type Card = {
  name: string;
  coin?: PlanTier;
  price: string;
  per: string;
  points: string[];
  /** The one card with a solid button and an edge, and the words on its flag. */
  flag?: string;
  action: { label: string; href: string };
};

function PlanCard({ name, coin, price, per, points, flag, action }: Card) {
  return (
    <article className={`hm-card hm-plan${flag ? " hm-plan--main" : ""}`}>
      {flag && <span className="hm-chip hm-plan-flag">{flag}</span>}
      <h3 className="hm-plan-name">
        {coin && <PlanCoin tier={coin} size={40} />}
        {name}
      </h3>
      <div>
        <b className="hm-plan-price">{price}</b>
        <div className="hm-plan-per">{per}</div>
      </div>
      <Ticks points={points} />
      <Link href={action.href} className={`hm-btn ${flag ? "hm-btn-primary" : "hm-btn-ghost"}`}>
        {action.label}
      </Link>
    </article>
  );
}

/** Every plan by name, at the prices the Owner set: the same names and amounts as the Plan page in the dashboard. */
export async function PlanCards() {
  const { products, recruiter, free, pro, lead, talent } = await shownPlans();
  const createPage = { label: "Create your page", href: "/signup" };
  const startHiring = { label: "Start hiring", href: "/signup?as=recruiter" };
  return (
    <PlanSwitch
      professionals={
        <>
          <div className="hm-plans">
            <PlanCard
              name="Free"
              price="₦0"
              per="for good"
              points={[
                "Your page, CV downloads and enquiries",
                `AI tailoring, ${free.aiRunsPerDay} a day`,
                `Keep ${free.savedCvs} tailored CVs`,
                "Choose whether hiring teams can find you",
              ]}
              action={createPage}
            />
            {talent.map((p) => {
              const tier = tierOf(p.id)!;
              return (
                <PlanCard
                  key={p.id}
                  name={TIER_NAMES[tier]}
                  coin={tier}
                  price={formatNaira(p.amountKobo)}
                  per={`for ${p.days} days`}
                  points={[
                    "Everything in Free",
                    `Up to ${pro.aiRunsPerDay} AI tailorings a day`,
                    `Keep ${pro.savedCvs} tailored CVs`,
                    p.blurb.replace(/\.$/, ""),
                  ]}
                  flag={p.id === lead.id ? "Most popular" : undefined}
                  action={createPage}
                />
              );
            })}
          </div>
          <p className="hm-plans-note">
            Starter, Plus and Elite give you the same Pro tools for longer. None of them renews by itself.
          </p>
        </>
      }
      recruiters={
        <>
          <div className="hm-plans hm-plans--two">
            <PlanCard
              name="Free trial"
              price="₦0"
              per={`for ${recruiter.trialDays} days`}
              points={[
                "Everything in Recruiter",
                `Send assessments to ${recruiter.trialCandidates} candidates`,
                "No card needed to start",
              ]}
              action={startHiring}
            />
            <PlanCard
              name="Recruiter"
              price={formatNaira(products.recruiter_30.amountKobo)}
              per={`for ${products.recruiter_30.days} days, after the trial`}
              points={[
                "Search people who chose to be found",
                "Evidence and gaps for every match",
                "Shortlist, compare and message people",
                `Send assessments to ${recruiter.paidCandidates} candidates a month`,
              ]}
              flag="Full plan"
              action={startHiring}
            />
          </div>
          <p className="hm-plans-note">Nothing is charged when the trial ends, and the plan never renews by itself.</p>
        </>
      }
    />
  );
}
