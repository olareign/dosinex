"use client";

import {
  describeRecallChanges,
  LIMIT_KEYS,
  LIMIT_LABEL,
  RECALL_FEATURE_LABEL,
  RECALL_FEATURES,
  RecallSettings,
} from "@dosinex/recall/admin";
import { useState } from "react";
import { saveRecallSettingsAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

/** Numbers stay as typed, so a half-typed one is never rewritten under the person's cursor. */
type Draft = { who: RecallSettings["who"]; text: Record<string, string>; features: RecallSettings["features"] };

const toDraft = (s: RecallSettings): Draft => ({
  who: s.who,
  features: { ...s.features },
  text: {
    ...Object.fromEntries(
      s.passes.flatMap((p, i) => [
        [`passes.${i}.usdCents`, String(p.usdCents / 100)],
        [`passes.${i}.ngnKobo`, String(p.ngnKobo / 100)],
      ]),
    ),
    ...Object.fromEntries(LIMIT_KEYS.map((k) => [`limits.${k}`, String(s.limits[k])])),
    nairaPerDollar: String(s.nairaPerDollar),
    onlineVideos: String(s.onlineVideos),
    monthlyCapCents: String(s.monthlyCapCents / 100),
  },
});
/** "23,000" and "4.50" are fine; anything else is a mistake to point out. */
const toNumber = (t = "") => {
  const plain = t.replaceAll(",", "").trim();
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : Number.NaN;
};
const small = (t?: string) => Math.round(toNumber(t) * 100);
const fromDraft = (saved: RecallSettings, d: Draft) =>
  RecallSettings.safeParse({
    who: d.who,
    features: d.features,
    passes: saved.passes.map((p, i) => ({
      days: p.days,
      usdCents: small(d.text[`passes.${i}.usdCents`]),
      ngnKobo: small(d.text[`passes.${i}.ngnKobo`]),
    })),
    limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, toNumber(d.text[`limits.${k}`])])),
    nairaPerDollar: toNumber(d.text.nairaPerDollar),
    onlineVideos: toNumber(d.text.onlineVideos),
    monthlyCapCents: small(d.text.monthlyCapCents),
  });

const WHO = [
  ["test", "Private test", "Only the people you let in."],
  [
    "anyone",
    "Anyone with a Dosinex account",
    "Everyone except the people you removed. It is free for them unless “Selling passes” is on.",
  ],
] as const;

export function RecallSettingsForm({ saved, version }: { saved: RecallSettings; version: number }) {
  const [draft, setDraft] = useState(() => toDraft(saved));
  const [open, setOpen] = useState(false);
  const parsed = fromDraft(saved, draft);
  const problems = new Map(parsed.success ? [] : parsed.error.issues.map((i) => [i.path.join("."), i.message]));
  const changes = parsed.success ? describeRecallChanges(saved, parsed.data) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  const field = (path: string, label: string, sign?: "$" | "₦", hidden?: boolean) => (
    <div className="sp-field" key={path}>
      <label htmlFor={path} className={hidden ? "sp-visually-hidden" : undefined}>
        {label}
      </label>
      <span className={sign && "adr-money"}>
        {sign && <span aria-hidden="true">{sign}</span>}
        <input
          id={path}
          className="sp-input"
          inputMode={sign === "$" ? "decimal" : "numeric"}
          placeholder={sign ? "Amount" : "Number"}
          maxLength={12}
          value={draft.text[path]}
          onChange={(e) => setDraft((d) => ({ ...d, text: { ...d.text, [path]: e.target.value } }))}
          aria-invalid={problems.has(path) || undefined}
          aria-describedby={problems.has(path) ? `${path}-problem` : undefined}
        />
      </span>
      {problems.has(path) && (
        <p className="ad-problem" id={`${path}-problem`}>
          {problems.get(path)}
        </p>
      )}
    </div>
  );

  const toggle = (name: (typeof RECALL_FEATURES)[number]) => (
    <li key={name}>
      <label>
        <span>
          <b>{RECALL_FEATURE_LABEL[name].label}</b>
          <small>When off: {RECALL_FEATURE_LABEL[name].off}</small>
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
        <section className="ad-card">
          <h2 id="who-h">Who can use Recall</h2>
          <fieldset className="ad-roles" aria-labelledby="who-h">
            {WHO.map(([value, label, note]) => (
              <label key={value} className={draft.who === value ? "is-on" : undefined}>
                <input
                  type="radio"
                  name="who"
                  value={value}
                  checked={draft.who === value}
                  onChange={() => setDraft((d) => ({ ...d, who: value }))}
                />
                <span>
                  <b>{label}</b>
                  <small>{note}</small>
                </span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="ad-card">
          <h2>Passes</h2>
          <p className="ad-note">
            {saved.features.passes
              ? "On sale now. A new price applies to the next person who buys."
              : "Nothing is on sale yet. Turn on the switch below to start."}
          </p>
          <ul className="ad-features">{toggle("passes")}</ul>
          <div className="adr-four">
            {saved.passes.map((p, i) => (
              <div key={p.days} className="adr-pass">
                <h3>{p.days === 1 ? "1 day" : `${p.days} days`}</h3>
                {field(`passes.${i}.usdCents`, `${p.days}-day pass in dollars`, "$", true)}
                {field(`passes.${i}.ngnKobo`, `${p.days}-day pass in naira`, "₦", true)}
              </div>
            ))}
          </div>
          <div className="adr-short">{field("nairaPerDollar", "Naira to one dollar")}</div>
          <p className="ad-hint">Only for adding up totals here.</p>
        </section>

        <section className="ad-card">
          <h2>Daily limits for each person</h2>
          <p className="ad-note">A limit stops new use until tomorrow. Nothing saved is removed.</p>
          <div className="adr-four">{LIMIT_KEYS.map((k) => field(`limits.${k}`, LIMIT_LABEL[k]))}</div>
        </section>

        <section className="ad-card" id="videos">
          <h2>Videos kept online</h2>
          <p className="ad-note">
            How many one person may keep at a time. A lower number deletes nothing. It only stops new ones.
          </p>
          <div className="adr-short">{field("onlineVideos", "Online videos for each person")}</div>
        </section>

        <section className="ad-card" id="cap">
          <h2>Monthly Claude limit</h2>
          <p className="ad-note">
            For everyone together. When it is used up, Recall uses its built-in questions and feedback until the 1st.
          </p>
          <div className="adr-short">{field("monthlyCapCents", "Limit in dollars", "$")}</div>
        </section>

        <section className="ad-card">
          <h2>Features</h2>
          <ul className="ad-features">
            {RECALL_FEATURES.filter((name) => name !== "passes").map((name) => toggle(name))}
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
        body="They apply in Recall straight away."
        confirmLabel="Save"
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => saveRecallSettingsAction(parsed.success ? parsed.data : null, version, code)}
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
