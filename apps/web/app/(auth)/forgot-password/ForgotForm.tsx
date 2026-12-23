"use client";

import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/sp/Field";
import { SubmitButton } from "@/components/sp/SubmitButton";
import { Turnstile } from "@/components/sp/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/public-env";
import { requestReset, type ForgotState } from "./actions";

export function ForgotForm() {
  const [state, action] = useActionState<ForgotState, FormData>(requestReset, {});
  const hint = "We'll email a reset link to the address on that account.";
  if (state.done) {
    return (
      <p className="sp-note" role="status">
        If an account matches, a reset link is on its way. It works once and expires in one hour. Nothing arrived? Check
        spam, or try again in a few minutes.
      </p>
    );
  }
  return (
    <form action={action} noValidate>
      {state.formError && (
        <p className="sp-alert" role="alert">
          {state.formError}
        </p>
      )}
      <Field id="identifier" label="Username or email" required hint={hint} error={state.error}>
        <input
          id="identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="sp-input"
          placeholder="you@example.com or your page address"
          defaultValue={state.identifier}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={fieldDescribedBy("identifier", { hint, error: state.error })}
        />
      </Field>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="forgot-password" resetKey={state} />
      <div>
        <SubmitButton pendingLabel="Sending…">Email me a reset link</SubmitButton>
      </div>
    </form>
  );
}
