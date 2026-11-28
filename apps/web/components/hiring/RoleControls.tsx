"use client";

import { Briefcase } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import {
  addToRoleAction,
  createRoleAction,
  moveStageAction,
  newAssessmentAction,
  removeFromRoleAction,
  updateRoleAction,
  type HiringResult,
} from "@/app/(recruit)/recruit/hiring-actions";
import { STAGE_LABEL, STAGES, type Stage } from "@/content/assessments";
import { TEMPLATES } from "@/content/assessment-templates";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";

/** "Add to <role>": one tap for the first role, a menu for the others. Says what happened next to the button. */
export function AddToRole({
  slug,
  name,
  roles,
  inRoles,
}: {
  slug: string;
  name: string;
  roles: { id: string; title: string }[];
  inRoles: { roleId: string; title: string; stage: Stage }[];
}) {
  const free = roles.filter((r) => !inRoles.some((x) => x.roleId === r.id));
  const [roleId, setRoleId] = useState(free[0]?.id ?? "");
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  if (roles.length === 0)
    return (
      <Link href="/recruit/roles" className="sp-btn sp-btn--ghost">
        <Briefcase size={16} aria-hidden="true" /> Open a role to add {name.split(" ")[0]}
      </Link>
    );
  const add = () =>
    start(async () => {
      const r = await addToRoleAction(slug, roleId);
      setMsg(r.ok ? { text: r.notice ?? "Added.", error: false } : { text: r.error, error: true });
    });
  return (
    <span className="hr-row">
      {inRoles.map((x) => (
        <span key={x.roleId} className={`hr-st hr-st--${x.stage}`}>
          {x.title}: {STAGE_LABEL[x.stage]}
        </span>
      ))}
      {free.length > 0 && (
        <>
          {free.length > 1 && (
            <label className="hr-move" style={{ minWidth: 160 }}>
              <span className="sp-visually-hidden">Role to add {name} to</span>
              <select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {free.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="sp-btn sp-btn--primary" onClick={add} disabled={pending || !roleId}>
            <Briefcase size={16} aria-hidden="true" />
            {pending ? "Adding…" : `Add to ${free.find((r) => r.id === roleId)?.title ?? "role"}`}
          </button>
        </>
      )}
      {msg && (
        <span className={msg.error ? "hr-field-err" : "hr-fine"} role="status">
          {msg.text}
        </span>
      )}
    </span>
  );
}

/** The "Move" control on a pipeline card: works without dragging, by keyboard or touch. */
export function MoveMenu({ roleId, slug, name, stage }: { roleId: string; slug: string; name: string; stage: Stage }) {
  const [to, setTo] = useState<Stage>(stage);
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const move = () =>
    start(async () => {
      const r = await moveStageAction(roleId, slug, to);
      setErr(r.ok ? "" : r.error);
    });
  const remove = () =>
    start(async () => {
      setAsking(false);
      const r = await removeFromRoleAction(roleId, slug);
      setErr(r.ok ? "" : r.error);
    });
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div className="hr-move">
        <label className="sp-visually-hidden" htmlFor={`mv-${slug}`}>
          Move {name} to
        </label>
        <select id={`mv-${slug}`} value={to} onChange={(e) => setTo(e.target.value as Stage)}>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {STAGE_LABEL[s]}
            </option>
          ))}
        </select>
        <button type="button" className="hr-mini" onClick={move} disabled={pending || to === stage}>
          {pending ? "…" : "Move"}
        </button>
        <button
          type="button"
          className="hr-mini hr-mini--danger"
          onClick={() => setAsking(true)}
          disabled={pending}
          aria-label={`Remove ${name} from this role`}
        >
          ✕
        </button>
      </div>
      {err && (
        <span className="hr-field-err" role="alert">
          {err}
        </span>
      )}
      <ConfirmDialog
        open={asking}
        title={`Remove ${name} from this role?`}
        body="They leave the pipeline. Their stage history and any assessment answers are kept."
        confirmLabel="Remove"
        pending={pending}
        onCancel={() => setAsking(false)}
        onConfirm={remove}
      />
    </div>
  );
}

function FieldError({ state, name }: { state: HiringResult | null; name: string }) {
  const msg = state && !state.ok ? state.field?.[name] : undefined;
  return msg ? <span className="hr-field-err">{msg}</span> : null;
}

/** New role, or edit one when `role` is given. */
export function RoleForm({ role }: { role?: { id: string; title: string; place: string; brief: string } }) {
  const action = role ? updateRoleAction.bind(null, role.id) : createRoleAction;
  const [state, run, pending] = useActionState<HiringResult | null, FormData>(action, null);
  return (
    <form action={run} className="hr-pad" noValidate>
      {state && !state.ok && (
        <p className="hr-error" role="alert">
          {state.error}
        </p>
      )}
      {state?.ok && state.notice && (
        <p className="hr-notice" role="status">
          {state.notice}
        </p>
      )}
      <div className="hr-two">
        <label className="hr-field">
          Role
          <input
            className="sp-input"
            name="title"
            defaultValue={role?.title}
            placeholder="e.g. Finance manager"
            maxLength={120}
            required
          />
          <FieldError state={state} name="title" />
        </label>
        <label className="hr-field">
          Place <small>optional</small>
          <input
            className="sp-input"
            name="place"
            defaultValue={role?.place}
            placeholder="e.g. Abuja, or Remote"
            maxLength={80}
          />
        </label>
      </div>
      <label className="hr-field">
        Who you need <small>Plain words. The assistant uses this to draft assessments.</small>
        <textarea
          className="sp-input"
          name="brief"
          defaultValue={role?.brief}
          rows={3}
          maxLength={600}
          placeholder="e.g. Chartered accountant, IFRS reporting and audit, 5+ years"
        />
        <FieldError state={state} name="brief" />
      </label>
      <button type="submit" className="sp-btn sp-btn--primary" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Saving…" : role ? "Save role" : "Open role"}
      </button>
    </form>
  );
}

/** Starts an assessment: the assistant drafts from the brief, or a template, or nothing. */
export function NewAssessment({ roleId }: { roleId: string }) {
  const [state, run, pending] = useActionState<HiringResult | null, FormData>(
    newAssessmentAction.bind(null, roleId),
    null,
  );
  return (
    <form action={run} className="hr-pad">
      {state && !state.ok && (
        <p className="hr-error" role="alert">
          {state.error}
        </p>
      )}
      <label className="hr-field">
        Start from
        <select className="sp-input" name="start" defaultValue="draft">
          <option value="draft">The assistant drafts it from your brief</option>
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              Template: {t.label}
            </option>
          ))}
          <option value="blank">Nothing, I will write it</option>
        </select>
      </label>
      <button type="submit" className="sp-btn sp-btn--primary" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Preparing…" : "Create assessment"}
      </button>
      <span className="hr-fine">Nothing is sent until you schedule it. You check and edit every question first.</span>
    </form>
  );
}
