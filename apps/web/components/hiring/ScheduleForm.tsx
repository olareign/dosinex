"use client";

import { useActionState, useState } from "react";
import { scheduleAction, type HiringResult } from "@/app/(recruit)/recruit/hiring-actions";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";
import { STAGE_LABEL, type Stage } from "@/content/assessments";

type Person = { slug: string; name: string; headline: string; stage: Stage; invited: boolean };

const local = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Pick people from the role, set the window, see the allowance, then confirm. Starts on Cancel. */
export function ScheduleForm({
  assessmentId,
  people,
  left,
  limit,
  resets,
}: {
  assessmentId: string;
  people: Person[];
  left: number;
  limit: number;
  resets: string;
}) {
  const [state, run, pending] = useActionState<HiringResult | null, FormData>(
    scheduleAction.bind(null, assessmentId),
    null,
  );
  const [picked, setPicked] = useState<Set<string>>(
    new Set(
      people
        .filter((p) => !p.invited && (p.stage === "saved" || p.stage === "contacted" || p.stage === "replied"))
        .map((p) => p.slug)
        .slice(0, left),
    ),
  );
  const [asking, setAsking] = useState(false);
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const now = new Date();
  const opens = local(new Date(now.getTime() + 10 * 60_000));
  const closes = local(new Date(now.getTime() + 3 * 86_400_000));
  const toggle = (s: string) =>
    setPicked((x) => (x.has(s) ? new Set([...x].filter((y) => y !== s)) : new Set([...x, s])));
  const after = left - picked.size;
  return (
    <form
      ref={setForm}
      action={run}
      className="hr-grid2"
      onSubmit={(e) => (asking ? undefined : (e.preventDefault(), setAsking(true)))}
    >
      <section className="hr-card" aria-label="People">
        <div className="hr-card-h">
          <h2>People in this role</h2>
          <span className="hr-fine">{picked.size} selected</span>
        </div>
        <div className="hr-pick">
          {people.map((p) => (
            <label key={p.slug}>
              <input
                type="checkbox"
                name="slug"
                value={p.slug}
                checked={picked.has(p.slug)}
                disabled={p.invited}
                onChange={() => toggle(p.slug)}
              />
              <span className="hr-av">{p.name.slice(0, 2).toUpperCase()}</span>
              <span>
                <b>{p.name}</b>
                <small>{p.invited ? "Already invited" : p.headline}</small>
              </span>
              <span className={`hr-st hr-st--${p.stage}`}>{STAGE_LABEL[p.stage]}</span>
            </label>
          ))}
          {people.length === 0 && (
            <p className="hr-pad hr-muted">Nobody in this role yet. Add people from search first.</p>
          )}
        </div>
      </section>
      <aside className="hr-card hr-pad">
        {state && !state.ok && (
          <p className="hr-error" role="alert">
            {state.error}
          </p>
        )}
        <div className="hr-two">
          <label className="hr-field">
            Opens
            <input className="sp-input" type="datetime-local" name="opensAt" defaultValue={opens} required />
          </label>
          <label className="hr-field">
            Closes
            <input className="sp-input" type="datetime-local" name="closesAt" defaultValue={closes} required />
            {state && !state.ok && state.field?.closesAt && (
              <span className="hr-field-err">{state.field.closesAt}</span>
            )}
          </label>
        </div>
        <input type="hidden" name="tz" value={now.getTimezoneOffset()} />
        <span className="hr-fine">In your own time zone. Each person gets the full time limit once they start.</span>
        <label className="hr-field">
          Reminder
          <select className="sp-input" name="reminderHours" defaultValue="24">
            <option value="24">24 hours before it closes</option>
            <option value="48">48 hours before it closes</option>
            <option value="0">No reminder</option>
          </select>
          <span className="hr-fine">Sent once, only to people who have not started.</span>
        </label>
        <label className="hr-field">
          Message to them <small>optional</small>
          <textarea
            className="sp-input"
            name="message"
            rows={4}
            maxLength={600}
            placeholder="e.g. Thanks for your interest in the role. This takes about 45 minutes and you can do it on your phone."
          />
          <span className="hr-fine">Shown with the invitation and in the email.</span>
        </label>
        <div className="hr-field">
          Integrity
          <span className="hr-choice ok" style={{ display: "grid", gap: 2 }}>
            <b>Standard</b>
            <span className="hr-fine">
              Full screen, leaving the window and paste are recorded and shown to you. Paste is blocked. Never an
              automatic fail. Camera checks come later.
            </span>
          </span>
        </div>
        <div className="hr-allow">
          <b>
            {Math.max(0, after)} of {limit} candidates left after sending
          </b>
          <div className="hr-prog">
            <i style={{ width: `${Math.min(100, ((limit - Math.max(0, after)) / limit) * 100)}%` }} />
          </div>
          <span className="hr-fine">{resets}</span>
          {after < 0 && (
            <span className="hr-field-err">
              Choose {-after} fewer {-after === 1 ? "person" : "people"}.
            </span>
          )}
        </div>
        <button type="submit" className="sp-btn sp-btn--primary" disabled={pending || picked.size === 0 || after < 0}>
          {pending ? "Sending…" : `Send to ${picked.size} ${picked.size === 1 ? "person" : "people"}`}
        </button>
        <span className="hr-fine">They get an email and see it on their dashboard. Each can accept or decline.</span>
      </aside>
      <ConfirmDialog
        open={asking}
        title={`Send this assessment to ${picked.size} ${picked.size === 1 ? "person" : "people"}?`}
        body="They are emailed and can accept or decline. Once someone starts, the questions can no longer change."
        confirmLabel="Send"
        pending={pending}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          form?.requestSubmit();
          setAsking(false);
        }}
      />
    </form>
  );
}
