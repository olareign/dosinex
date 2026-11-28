"use client";

import { useActionState } from "react";
import { saveRecruiterProfileAction, type HiringResult } from "@/app/(recruit)/recruit/hiring-actions";

/** Settings → Your profile. Errors show on the field and in a banner; success says what changes. */
export function RecruiterProfileForm({ name, company, email }: { name: string; company: string; email: string }) {
  const [state, run, pending] = useActionState<HiringResult | null, FormData>(saveRecruiterProfileAction, null);
  const err = (k: string) => (state && !state.ok ? state.field?.[k] : undefined);
  return (
    <form action={run} className="hr-pad" noValidate>
      {state && !state.ok && (
        <p className="hr-error" role="alert">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p className="hr-notice" role="status">
          {state.notice}
        </p>
      )}
      <div className="hr-two">
        <label className="hr-field">
          Your name
          <input className="sp-input" name="name" defaultValue={name} maxLength={120} placeholder="e.g. Kemi Adeyemi" />
          {err("name") && <span className="hr-field-err">{err("name")}</span>}
        </label>
        <label className="hr-field">
          Company
          <input
            className="sp-input"
            name="company"
            defaultValue={company}
            maxLength={120}
            placeholder="e.g. Northstar Hiring"
          />
          {err("company") && <span className="hr-field-err">{err("company")}</span>}
        </label>
      </div>
      <label className="hr-field">
        Email <small>used to sign in and for replies; not changeable here</small>
        <input className="sp-input" value={email} readOnly placeholder="you@company.com" />
      </label>
      <button type="submit" className="sp-btn sp-btn--primary" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
