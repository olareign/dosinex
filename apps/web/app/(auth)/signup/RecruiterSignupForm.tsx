"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/sp/Field";
import { PasswordInput } from "@/components/sp/PasswordInput";
import { SubmitButton } from "@/components/sp/SubmitButton";
import { Turnstile } from "@/components/sp/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/public-env";
import { tracker } from "@/lib/track";
import { signUpRecruiter, type RecruiterSignupField, type RecruiterSignupState } from "./actions";

const PLACEHOLDERS: Partial<Record<RecruiterSignupField, string>> = {
  name: "e.g. Chiamaka Eze",
  company: "e.g. Brightpath Talent",
  email: "you@company.com",
};

export function RecruiterSignupForm() {
  const [state, action] = useActionState<RecruiterSignupState, FormData>(signUpRecruiter, {});
  const err = (f: RecruiterSignupField) => state.fieldErrors?.[f];
  const props = (f: RecruiterSignupField) => ({
    id: f,
    name: f,
    required: true,
    placeholder: PLACEHOLDERS[f],
    "aria-invalid": err(f) ? true : undefined,
    "aria-describedby": fieldDescribedBy(f, { error: err(f) }),
  });
  const agreeError = err("agree");
  return (
    <form action={action} onSubmit={() => tracker.signingUp("recruiter")} noValidate>
      {state.formError && (
        <p className="sp-alert" role="alert">
          {state.formError} {state.formError.startsWith("Your account") && <Link href="/login">Sign in</Link>}
        </p>
      )}
      <Field id="name" label="Your name" required error={err("name")}>
        <input {...props("name")} className="sp-input" autoComplete="name" defaultValue={state.values?.name} />
      </Field>
      <Field id="company" label="Company or agency" required error={err("company")}>
        <input
          {...props("company")}
          className="sp-input"
          autoComplete="organization"
          defaultValue={state.values?.company}
        />
      </Field>
      <Field id="email" label="Work email" required error={err("email")}>
        <input
          {...props("email")}
          className="sp-input"
          type="email"
          autoComplete="email"
          defaultValue={state.values?.email}
        />
      </Field>
      <Field id="password" label="Password" required error={err("password")}>
        <PasswordInput {...props("password")} placeholder="At least 10 characters" autoComplete="new-password" />
      </Field>
      <div className="sp-field">
        <label className="sp-check" htmlFor="agree">
          <input
            id="agree"
            name="agree"
            type="checkbox"
            required
            defaultChecked={state.values?.agree}
            aria-invalid={agreeError ? true : undefined}
            aria-describedby={agreeError ? "agree-error" : undefined}
          />
          <span>
            I have read and agree to the{" "}
            <Link href="/terms" target="_blank" rel="noopener">
              Terms of service
            </Link>{" "}
            and the{" "}
            <Link href="/privacy" target="_blank" rel="noopener">
              Privacy policy
            </Link>
            .
          </span>
        </label>
        {agreeError && (
          <span id="agree-error" className="sp-field-error" role="alert">
            {agreeError}
          </span>
        )}
      </div>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="signup-recruiter" resetKey={state} />
      <div>
        <SubmitButton pendingLabel="Setting up…">Start hiring</SubmitButton>
      </div>
    </form>
  );
}
