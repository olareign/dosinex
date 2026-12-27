import type { PassTier, PlanNow } from "@dosinex/recall";
import "./tiers.css";

/** For `data-tier`, which carries the colour. */
export const metal = (tier?: PassTier | null) => tier?.toLowerCase();

/** The pass on the account. Nothing for people without one of their own. */
export const TierTag = ({ plan }: { plan: PlanNow }) =>
  plan.pass?.tier ? (
    <span className="tag" data-tier={metal(plan.pass.tier)}>
      {plan.pass.tier}
      <span className="sr"> pass</span>
    </span>
  ) : null;
