"use client";

import { useActionState } from "react";
import { applyRewards, type OpenReward } from "@dosinex/shared";
import { formatNaira, tierOf, type Product } from "@/content/billing";
import { PlanCoin } from "./PlanCoin";

/** `key` names one press of a button, so pressing twice opens one checkout. A failed try comes back with a new one. */
export type BuyState = { error?: string; key?: string };
export type BuyAction = (prev: BuyState, formData: FormData) => Promise<BuyState>;

/**
 * One button per plan. Pressing it opens Paystack's own payment page (the server action redirects there), so card
 * details never pass through Dosinex. While it opens the button says so; a failure is shown above the plans.
 */
export function BuyPlans({
  products,
  action,
  disabledReason,
  featured,
  buyKey,
  rewards = [],
}: {
  products: Product[];
  action: BuyAction;
  /** Shown instead of buy buttons, e.g. payments not switched on, or a demo account. */
  disabledReason?: string;
  featured?: Product["id"];
  buyKey: string;
  /** Referral credit and discounts, taken off the same way the API does when it opens the checkout. */
  rewards?: OpenReward[];
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const plans = products.map((p) => ({ ...p, ...applyRewards(p.amountKobo, rewards) }));
  return (
    <div className="bill">
      {state.error && (
        <p className="sp-alert" role="alert">
          {state.error}
        </p>
      )}
      {disabledReason && <p className="cms-notice">{disabledReason}</p>}
      <ul className="bill-plans">
        {plans.map((p) => (
          <li key={p.id} className={`bill-plan${p.id === featured ? " bill-plan--featured" : ""}`}>
            <div className="bill-plan-head">
              {tierOf(p.id) && <PlanCoin tier={tierOf(p.id)!} size={44} />}
              <h3>{p.name}</h3>
            </div>
            <p className="bill-price">
              {formatNaira(p.payKobo)} <small>for {p.days} days</small>
            </p>
            {p.offKobo > 0 && (
              <p className="bill-off">
                {formatNaira(p.offKobo)} off {formatNaira(p.amountKobo)} from your referrals
              </p>
            )}
            <p className="bill-blurb">{p.blurb}</p>
            <form action={formAction}>
              <input type="hidden" name="product" value={p.id} />
              <input type="hidden" name="key" value={`${state.key ?? buyKey}-${p.id}`} />
              <button
                type="submit"
                className={`sp-btn ${p.id === featured ? "sp-btn--primary" : "sp-btn--ghost"}`}
                disabled={pending || Boolean(disabledReason)}
                aria-busy={pending}
              >
                {pending ? "Opening Paystack…" : `Pay ${formatNaira(p.payKobo)}`}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <p className="bill-fine">
        You pay on Paystack&apos;s secure page by card, bank transfer or USSD. A plan does not renew by itself: nothing
        is charged again unless you buy again. Buying before a plan ends adds the days on top.
      </p>
    </div>
  );
}
