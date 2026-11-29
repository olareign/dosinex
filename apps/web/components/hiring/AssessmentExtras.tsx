"use client";

import { Camera, MonitorUp, UserPlus, X } from "lucide-react";
import { useState, useTransition } from "react";
import {
  addReviewerAction,
  removeReviewerAction,
  saveStrictAction,
  type HiringResult,
} from "@/app/(recruit)/recruit/hiring-actions";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";

/*
 * Builder side panels: strict checks and the "Skill checked" badge (canvas C1, C4), and other reviewers (canvas C3).
 */

function Status({ state }: { state: HiringResult | null }) {
  if (!state) return null;
  return state.ok ? (
    state.notice ? (
      <p className="hr-notice" role="status">
        {state.notice}
      </p>
    ) : null
  ) : (
    <p className="hr-error" role="alert">
      {state.error}
    </p>
  );
}

export function StrictForm({
  id,
  strict,
  badgeSkill,
  locked,
}: {
  id: string;
  strict: { camera?: boolean; screen?: boolean };
  badgeSkill: string;
  locked: boolean;
}) {
  const [v, setV] = useState({ camera: Boolean(strict.camera), screen: Boolean(strict.screen), badgeSkill });
  const [state, setState] = useState<HiringResult | null>(null);
  const [pending, start] = useTransition();
  const err = state && !state.ok ? state.field?.badgeSkill : undefined;
  return (
    <div className="hr-pad">
      <b>Strict checks</b>
      <span className="hr-fine">
        People agree to these before they start. A still is taken every two minutes, kept for 90 days, and seen only by
        you and your reviewers. Nothing fails anyone automatically.
      </span>
      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 8 }}>
        <label className="hr-check">
          <input type="checkbox" checked={v.camera} onChange={(e) => setV({ ...v, camera: e.target.checked })} />
          <Camera size={15} aria-hidden="true" /> Camera on during the assessment
        </label>
        <label className="hr-check">
          <input type="checkbox" checked={v.screen} onChange={(e) => setV({ ...v, screen: e.target.checked })} />
          <MonitorUp size={15} aria-hidden="true" /> Share the whole screen (computers only)
        </label>
        <label className="hr-field">
          Skill checked badge <small>optional; people who pass may show it on their page</small>
          <input
            className="sp-input"
            value={v.badgeSkill}
            maxLength={60}
            placeholder="e.g. IFRS reporting"
            aria-invalid={Boolean(err)}
            onChange={(e) => setV({ ...v, badgeSkill: e.target.value })}
          />
          {err && <span className="hr-field-err">{err}</span>}
        </label>
        <button
          type="button"
          className="sp-btn sp-btn--ghost"
          style={{ justifySelf: "start" }}
          disabled={pending}
          onClick={() => start(async () => setState(await saveStrictAction(id, v)))}
        >
          {pending ? "Saving…" : "Save checks"}
        </button>
      </fieldset>
      {locked && <span className="hr-fine">Someone has started, so the checks can no longer change.</span>}
      <Status state={state} />
    </div>
  );
}

export function ReviewersPanel({ id, reviewers }: { id: string; reviewers: { email: string; name: string }[] }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<HiringResult | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const err = state && !state.ok ? state.field?.email : undefined;
  return (
    <div className="hr-pad">
      <b>Reviewers</b>
      <span className="hr-fine">
        Other recruiters who mark with you. Each gives their own marks; the score is their average until you give yours.
        When they differ a lot, the answer shows as needing you.
      </span>
      {reviewers.length > 0 && (
        <ul className="hr-list" style={{ display: "grid", gap: 6 }}>
          {reviewers.map((r) => (
            <li key={r.email} className="hr-row" style={{ justifyContent: "space-between" }}>
              <span style={{ minWidth: 0 }}>
                <b>{r.name}</b> <span className="hr-fine">{r.email}</span>
              </span>
              <button
                type="button"
                className="hr-mini hr-mini--danger"
                aria-label={`Remove ${r.name}`}
                onClick={() => setRemoving(r.email)}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="hr-row"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await addReviewerAction(id, email);
            setState(r);
            if (r.ok) setEmail("");
          });
        }}
      >
        <label style={{ flex: 1, minWidth: 0 }}>
          <span className="sp-visually-hidden">Reviewer email</span>
          <input
            className="sp-input"
            type="email"
            inputMode="email"
            maxLength={254}
            value={email}
            placeholder="colleague@company.com"
            aria-invalid={Boolean(err)}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button type="submit" className="sp-btn sp-btn--ghost" disabled={pending || !email.trim()}>
          <UserPlus size={15} aria-hidden="true" /> {pending ? "Adding…" : "Add"}
        </button>
      </form>
      {err && <span className="hr-field-err">{err}</span>}
      <Status state={state} />
      <ConfirmDialog
        open={removing !== null}
        title="Remove this reviewer?"
        body="They stop seeing the results. The marks they already gave stay in the record."
        confirmLabel="Remove"
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          start(async () => {
            const who = removing;
            setRemoving(null);
            if (who) setState(await removeReviewerAction(id, who));
          })
        }
      />
    </div>
  );
}
