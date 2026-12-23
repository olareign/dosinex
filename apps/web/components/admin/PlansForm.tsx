"use client";

import {
  describeChanges,
  FEATURE_LABELS,
  PlatformSettings,
  PRODUCT_IDS,
  PRODUCTS,
  type FeatureName,
  type ProductId,
} from "@dosinex/shared";
import { useState } from "react";
import { savePlansAction } from "@/app/(platform)/admin/plans-actions";
import { Button } from "@/components/sp/Button";
import { AdminDialog } from "./Dialog";

type Counts = { free: number; pro: number; trial: number; paid: number };

/** Every number is kept as typed, so a half-typed value is never rewritten under the person's cursor. */
type Draft = {
  prices: Record<ProductId, { naira: string; onSale: boolean }>;
  limits: Record<string, string>;
  features: Record<FeatureName, boolean>;
};

const LIMITS = {
  free: [
    ["free.projects", "Projects on a page", "No limit"],
    ["free.savedCvs", "Tailored CVs kept", "3"],
    ["free.aiRunsPerDay", "AI tailorings a day", "5"],
  ],
  pro: [
    ["pro.projects", "Projects on a page", "No limit"],
    ["pro.savedCvs", "Tailored CVs kept", "10"],
    ["pro.aiRunsPerDay", "AI tailorings a day", "15"],
    ["pro.claudeRunsPerDay", "Claude tailorings a day", "20"],
  ],
  recruiter: [
    ["recruiter.trialDays", "Free trial, in days", "14"],
    ["recruiter.trialCandidates", "Candidates during the trial", "5"],
    ["recruiter.paidCandidates", "Candidates a paid month", "10"],
  ],
} as const;

const toDraft = (s: PlatformSettings): Draft => ({
  prices: Object.fromEntries(
    PRODUCT_IDS.map((id) => [id, { naira: String(s.prices[id].amountKobo / 100), onSale: s.prices[id].onSale }]),
  ) as Draft["prices"],
  limits: Object.fromEntries(
    Object.values(LIMITS)
      .flat()
      .map(([path]) => {
        const [group, key] = path.split(".") as ["free", "projects"];
        return [path, s[group][key] === null ? "" : String(s[group][key])];
      }),
  ),
  features: { ...s.features },
});

const toNumber = (text: string) => (/^\s*\d+(\.\d{1,2})?\s*$/.test(text) ? Number(text) : Number.NaN);

/** `referrals` has its own page, so its saved rules pass through untouched. */
function fromDraft(d: Draft, referrals: PlatformSettings["referrals"]) {
  const value: Record<string, Record<string, unknown>> = { free: {}, pro: {}, recruiter: {} };
  for (const [path, text] of Object.entries(d.limits)) {
    const [group, key] = path.split(".");
    // An empty projects box means no limit; any other empty box is a mistake to point out.
    value[group][key] = key === "projects" && !text.trim() ? null : toNumber(text);
  }
  const prices = Object.fromEntries(
    PRODUCT_IDS.map((id) => [
      id,
      { amountKobo: Math.round(toNumber(d.prices[id].naira) * 100), onSale: d.prices[id].onSale },
    ]),
  );
  return PlatformSettings.safeParse({ ...value, prices, features: d.features, referrals });
}

export function PlansForm({ saved, version, counts }: { saved: PlatformSettings; version: number; counts: Counts }) {
  const [draft, setDraft] = useState(() => toDraft(saved));
  const [open, setOpen] = useState(false);

  const parsed = fromDraft(draft, saved.referrals);
  const problems = new Map(
    parsed.success ? [] : parsed.error.issues.map((i) => [i.path.slice(0, 2).join("."), i.message]),
  );
  const changes = parsed.success ? describeChanges(saved, parsed.data) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  const price = (id: ProductId, patch: Partial<Draft["prices"][ProductId]>) =>
    setDraft((d) => ({ ...d, prices: { ...d.prices, [id]: { ...d.prices[id], ...patch } } }));

  const problem = (path: string) =>
    problems.has(path) && (
      <p className="ad-problem" id={`${path}-problem`}>
        {problems.get(path)}
      </p>
    );

  const limits = (rows: readonly (readonly [string, string, string])[]) =>
    rows.map(([path, label, hint]) => (
      <div className="sp-field" key={path}>
        <label htmlFor={path}>{label}</label>
        <input
          id={path}
          className="sp-input"
          inputMode="numeric"
          placeholder={hint}
          value={draft.limits[path]}
          onChange={(e) => setDraft((d) => ({ ...d, limits: { ...d.limits, [path]: e.target.value } }))}
          aria-invalid={problems.has(path) || undefined}
          aria-describedby={problems.has(path) ? `${path}-problem` : undefined}
        />
        {problem(path)}
      </div>
    ));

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
        <section className="ad-card" aria-labelledby="prices-h">
          <h2 id="prices-h">Prices</h2>
          <p className="ad-note">In naira. A payment already started keeps the price it was shown.</p>
          <ul className="ad-prices">
            {PRODUCT_IDS.map((id) => (
              <li key={id}>
                <label htmlFor={`prices.${id}`}>{PRODUCTS[id].name}</label>
                <span className="ad-naira">
                  <span aria-hidden="true">₦</span>
                  <input
                    id={`prices.${id}`}
                    className="sp-input"
                    inputMode="decimal"
                    placeholder="Amount"
                    value={draft.prices[id].naira}
                    onChange={(e) => price(id, { naira: e.target.value })}
                    aria-invalid={problems.has(`prices.${id}`) || undefined}
                  />
                </span>
                <label className="ad-tick">
                  <input
                    type="checkbox"
                    checked={draft.prices[id].onSale}
                    onChange={(e) => price(id, { onSale: e.target.checked })}
                  />
                  On sale
                </label>
                {problem(`prices.${id}`)}
              </li>
            ))}
          </ul>
        </section>

        <div className="ad-trio">
          <section className="ad-card">
            <h2>Free plan</h2>
            <p className="ad-note">
              {counts.free} {counts.free === 1 ? "account" : "accounts"}
            </p>
            {limits(LIMITS.free)}
          </section>
          <section className="ad-card">
            <h2>Pro plan</h2>
            <p className="ad-note">
              {counts.pro} {counts.pro === 1 ? "account" : "accounts"}
            </p>
            {limits(LIMITS.pro)}
          </section>
          <section className="ad-card">
            <h2>Recruiters</h2>
            <p className="ad-note">
              {counts.trial} on trial, {counts.paid} paying
            </p>
            {limits(LIMITS.recruiter)}
          </section>
        </div>

        <section className="ad-card" aria-labelledby="features-h">
          <h2 id="features-h">Features</h2>
          <ul className="ad-features">
            {(Object.keys(FEATURE_LABELS) as FeatureName[]).map((name) => (
              <li key={name}>
                <label>
                  <span>
                    <b>{FEATURE_LABELS[name].label}</b>
                    <small>When off: {FEATURE_LABELS[name].off}</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="ad-switch"
                    checked={draft.features[name]}
                    onChange={(e) => setDraft((d) => ({ ...d, features: { ...d.features, [name]: e.target.checked } }))}
                  />
                </label>
              </li>
            ))}
          </ul>
        </section>

        <div className="ad-savebar">
          <span role="status">
            {!parsed.success
              ? "Fix the fields marked above."
              : changes.length
                ? `${changes.length} ${changes.length === 1 ? "change" : "changes"} not saved`
                : "Everything is saved."}
          </span>
          <Button onClick={() => setDraft(toDraft(saved))} disabled={!dirty}>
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
        body="They apply straight away, on the public pages too."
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
