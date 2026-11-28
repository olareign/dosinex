"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { newAssessmentForRoleAction, type HiringResult } from "@/app/(recruit)/recruit/hiring-actions";
import { TEMPLATES } from "@/content/assessment-templates";

/** One row at the top of Assessments: which role, how to start, Create. Nothing is sent until it is scheduled. */
export function NewAssessmentBar({
  roles,
  disabled,
  initialStart = "draft",
}: {
  roles: { id: string; title: string }[];
  disabled: boolean;
  initialStart?: string;
}) {
  const [state, run, pending] = useActionState<HiringResult | null, FormData>(newAssessmentForRoleAction, null);
  const [start, setStart] = useState(initialStart);
  if (roles.length === 0)
    return (
      <section className="hr-card na-bar">
        <b>New assessment</b>
        <span className="hr-muted">Open a role first. An assessment always belongs to a role.</span>
        <Link href="/recruit/roles" className="sp-btn sp-btn--primary">
          Open a role
        </Link>
      </section>
    );
  return (
    <form action={run} className="hr-card na-bar" aria-label="New assessment" id="new">
      <b>New assessment</b>
      <label className="na-field">
        <span>For which role</span>
        <select name="roleId" className="sp-input" defaultValue={roles[0]!.id} disabled={disabled}>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
      </label>
      <div className="na-start" role="radiogroup" aria-label="How to start">
        {[
          ["draft", "Draft from the brief"],
          ["template", "Use a template"],
          ["blank", "Write my own"],
        ].map(([v, label]) => (
          <label
            key={v}
            className={start === v || (v === "template" && TEMPLATES.some((t) => t.id === start)) ? "on" : ""}
          >
            <input
              type="radio"
              name="startKind"
              checked={start === v || (v === "template" && TEMPLATES.some((t) => t.id === start))}
              onChange={() => setStart(v === "template" ? TEMPLATES[0]!.id : v!)}
            />
            {label}
          </label>
        ))}
      </div>
      {TEMPLATES.some((t) => t.id === start) && (
        <label className="na-field">
          <span>Template</span>
          <select className="sp-input" value={start} onChange={(e) => setStart(e.target.value)}>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <input type="hidden" name="start" value={start} />
      <button type="submit" className="sp-btn sp-btn--primary" disabled={pending || disabled}>
        {pending ? "Preparing…" : "Create"}
      </button>
      {state && !state.ok && (
        <p className="hr-field-err na-err" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
