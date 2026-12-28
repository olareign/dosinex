"use client";

import { ADMIN_PASSWORD_MIN } from "@dosinex/shared";
import { useActionState, useEffect, useState } from "react";
import { changePasswordAction, type PasswordState } from "@/app/(platform)/admin/account-actions";
import { PasswordInput } from "@/components/sp/PasswordInput";
import { SubmitButton } from "@/components/sp/SubmitButton";
import { CodeInput } from "./Dialog";
import { useStatus } from "./Status";

const FIELDS = [
  { name: "current", label: "Current password", complete: "current-password", hint: "The one you sign in with" },
  { name: "next", label: "New password", complete: "new-password", hint: `At least ${ADMIN_PASSWORD_MIN} characters` },
  { name: "again", label: "Repeat new password", complete: "new-password", hint: "Type it again" },
] as const;

export function ChangePassword({ email }: { email: string }) {
  const [state, action] = useActionState<PasswordState, FormData>(changePasswordAction, {});
  const [code, setCode] = useState("");
  // Fields are uncontrolled, so React empties the form after each attempt. The code is single use, so clear it too.
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    setCode("");
  }
  const tell = useStatus();
  useEffect(() => {
    if (state.done) tell({ ok: true, message: "Password changed. Every other device has been signed out." });
    else if (state.error) tell({ ok: false, error: Object.values(state.fields ?? {}).join(" ") || state.error });
  }, [state, tell]);
  return (
    <form action={action} noValidate className="ad-form">
      {state.error && (
        <p className="ad-problem" role="alert">
          {state.error}
        </p>
      )}
      {/* Lets a password manager save it under the right account. */}
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      {FIELDS.map((f) => (
        <div className="sp-field" key={f.name}>
          <label htmlFor={f.name}>{f.label}</label>
          <PasswordInput
            id={f.name}
            name={f.name}
            autoComplete={f.complete}
            placeholder={f.hint}
            maxLength={128}
            required
            aria-invalid={state.fields?.[f.name] ? true : undefined}
            aria-describedby={state.fields?.[f.name] ? `${f.name}-problem` : undefined}
          />
          {state.fields?.[f.name] && (
            <p className="ad-problem" id={`${f.name}-problem`}>
              {state.fields[f.name]}
            </p>
          )}
        </div>
      ))}
      <div className="sp-field">
        <label htmlFor="code">Code from your app</label>
        <CodeInput
          id="code"
          name="code"
          value={code}
          onChange={setCode}
          describedBy={state.fields?.code ? "code-problem" : undefined}
        />
        {state.fields?.code && (
          <p className="ad-problem" id="code-problem">
            {state.fields.code}
          </p>
        )}
      </div>
      <SubmitButton pendingLabel="Saving…">Change password</SubmitButton>
    </form>
  );
}
