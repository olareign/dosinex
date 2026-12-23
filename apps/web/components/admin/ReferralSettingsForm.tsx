"use client";

import { describeChanges, describeReward, PlatformSettings, type ReferralSettings } from "@dosinex/shared";
import { useState, type ReactNode } from "react";
import { savePlansAction } from "@/app/(platform)/admin/plans-actions";
import { Button } from "@/components/sp/Button";
import { AdminDialog } from "./Dialog";

const NUMBERS = ["fixedKobo", "percent", "discountPercent", "everyReferrals", "freeDays"] as const;
type NumberField = (typeof NUMBERS)[number];
/** Numbers stay as typed until they are saved. */
type Draft = Omit<ReferralSettings, NumberField> & Record<NumberField, string>;

const toDraft = (r: ReferralSettings): Draft => ({
  ...r,
  fixedKobo: String(r.fixedKobo / 100),
  percent: String(r.percent),
  discountPercent: String(r.discountPercent),
  everyReferrals: String(r.everyReferrals),
  freeDays: String(r.freeDays),
});
const toNumber = (text: string) => (/^\s*\d+(\.\d{1,2})?\s*$/.test(text) ? Number(text) : Number.NaN);

const REWARDS: Record<ReferralSettings["reward"], { label: string; hint: string }> = {
  fixed: { label: "A fixed amount", hint: "The same naira amount for every person" },
  percent: { label: "Share of payment", hint: "A percentage of what the person first pays" },
  discount: { label: "Money off a plan", hint: "A percentage off the referrer's next pass" },
  free_days: { label: "A free plan", hint: "Free Pro time after referring enough people" },
};

export function ReferralSettingsForm({ saved, version }: { saved: PlatformSettings; version: number }) {
  const [draft, setDraft] = useState(() => toDraft(saved.referrals));
  const [open, setOpen] = useState(false);

  const parsed = PlatformSettings.safeParse({
    ...saved,
    referrals: {
      ...draft,
      ...Object.fromEntries(NUMBERS.map((f) => [f, toNumber(draft[f])])),
      fixedKobo: Math.round(toNumber(draft.fixedKobo) * 100),
    },
  });
  const problems = new Map(parsed.success ? [] : parsed.error.issues.map((i) => [String(i.path[1]), i.message]));
  const changes = parsed.success ? describeChanges(saved, parsed.data) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved.referrals));
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const money = draft.reward === "fixed" || draft.reward === "percent";

  const number = (field: NumberField, label: string, placeholder: string, unit?: string) => (
    <div className="sp-field" key={field}>
      <label htmlFor={field}>{label}</label>
      <span className={unit ? "ad-naira" : undefined}>
        {unit && <span aria-hidden="true">{unit}</span>}
        <input
          id={field}
          className="sp-input"
          inputMode="numeric"
          placeholder={placeholder}
          value={draft[field]}
          onChange={(e) => set({ [field]: e.target.value })}
          aria-invalid={problems.has(field) || undefined}
          aria-describedby={problems.has(field) ? `${field}-problem` : undefined}
        />
      </span>
      {problems.has(field) && (
        <p className="ad-problem" id={`${field}-problem`}>
          {problems.get(field)}
        </p>
      )}
    </div>
  );

  const choice = (name: "reward" | "countsOn" | "payout", value: string, label: string, hint: string, off = false) => (
    <label className="ad-choice" key={value}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={draft[name] === value}
        disabled={off}
        onChange={() =>
          set({
            [name]: value,
            // A share of a payment needs a payment to share.
            ...(value === "percent" ? { countsOn: "first_payment" as const } : {}),
          })
        }
      />
      <span>
        <b>{label}</b>
        <small>{hint}</small>
      </span>
    </label>
  );

  const group = (title: string, children: ReactNode, wide = false) => (
    <fieldset className={`ad-choices${wide ? " ad-choices--wide" : ""}`}>
      <legend>{title}</legend>
      {children}
    </fieldset>
  );

  return (
    <>
      <form
        className="ad-plans"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (changes.length) setOpen(true);
        }}
      >
        <section className="ad-card" aria-labelledby="ref-rules">
          <h2 id="ref-rules">Rules</h2>
          <ul className="ad-features">
            <li>
              <label>
                <span>
                  <b>Referrals</b>
                  <small>
                    When off: no codes, no sign-up box, no pop-up and no new rewards. Rewards already earned are kept.
                  </small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="ad-switch"
                  checked={draft.enabled}
                  onChange={(e) => set({ enabled: e.target.checked })}
                />
              </label>
            </li>
          </ul>

          {group(
            "What the referrer gets",
            Object.entries(REWARDS).map(([value, r]) => choice("reward", value, r.label, r.hint)),
            true,
          )}
          <div className="ad-ref-numbers">
            {draft.reward === "fixed" && number("fixedKobo", "Amount for each person", "500", "₦")}
            {draft.reward === "percent" && number("percent", "Share of the first payment (%)", "10")}
            {draft.reward === "discount" && number("discountPercent", "Money off the next pass (%)", "20")}
            {draft.reward === "free_days" && [
              number("everyReferrals", "People to refer", "5"),
              number("freeDays", "Free days of Pro", "30"),
            ]}
          </div>

          {group("When a referral counts", [
            choice("countsOn", "first_payment", "When they first pay", "Safest: fake accounts earn nothing"),
            choice(
              "countsOn",
              "signup",
              "When they sign up",
              draft.reward === "percent" ? "Not possible with a share of the payment" : "Faster, but easier to abuse",
              draft.reward === "percent",
            ),
          ])}
          {money &&
            group("How the money is given", [
              choice("payout", "cash", "You send it", "You transfer the money, then mark it as paid below"),
              choice("payout", "credit", "Credit on Dosinex", "It comes off their next pass by itself"),
            ])}
          {parsed.success && (
            <p className="ad-ref-says">
              Each referrer gets <b>{describeReward(parsed.data.referrals)}</b>.
            </p>
          )}
          <p className="ad-note">New rules apply to new rewards. What someone has already earned never changes.</p>
        </section>

        <div className="ad-savebar">
          <span role="status">
            {!parsed.success
              ? "Fix the fields marked above."
              : changes.length
                ? `${changes.length} ${changes.length === 1 ? "change" : "changes"} not saved`
                : "Everything is saved."}
          </span>
          <Button onClick={() => setDraft(toDraft(saved.referrals))} disabled={!dirty}>
            Undo changes
          </Button>
          <Button type="submit" variant="primary" disabled={!changes.length}>
            Save changes
          </Button>
        </div>
      </form>

      <AdminDialog
        open={open}
        title="Save these changes?"
        body="They apply straight away."
        confirmLabel="Save"
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => savePlansAction(parsed.success ? parsed.data : null, version, code)}
      >
        <ul className="ad-changes">
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </AdminDialog>
    </>
  );
}
