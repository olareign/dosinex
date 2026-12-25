"use client";

import { useActionState } from "react";
import { Field, fieldDescribedBy } from "@/components/sp/Field";
import { SubmitButton } from "@/components/sp/SubmitButton";
import { Turnstile } from "@/components/sp/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/public-env";
import { tracker } from "@/lib/track";
import { startRecruiting, type RecruiterField, type RecruiterState } from "./actions";

const PLACEHOLDERS: Record<RecruiterField, string> = { name: "e.g. Chiamaka Eze", company: "e.g. Brightpath Talent" };

export function RecruiterForm() {
  const [state, action] = useActionState<RecruiterState, FormData>(startRecruiting, {});
  const err = (f: RecruiterField) => state.fieldErrors?.[f];
  const control = (f: RecruiterField) => ({
    id: f,
    name: f,
    required: true,
    className: "sp-input",
    defaultValue: state.values?.[f],
    placeholder: PLACEHOLDERS[f],
    "aria-invalid": err(f) ? true : undefined,
    "aria-describedby": fieldDescribedBy(f, { error: err(f) }),
  });
  return (
    <form action={action} onSubmit={() => tracker.signingUp("recruiter")} noValidate>
      {state.formError && (
        <p className="sp-alert" role="alert">
          {state.formError}
        </p>
      )}
      <Field id="name" label="Your name" required error={err("name")}>
        <input {...control("name")} autoComplete="name" />
      </Field>
      <Field id="company" label="Company or agency" required error={err("company")}>
        <input {...control("company")} autoComplete="organization" />
      </Field>
      <Turnstile siteKey={TURNSTILE_SITE_KEY} action="onboarding-recruiter" resetKey={state} />
      <div>
        <SubmitButton pendingLabel="Setting up…">Start hiring</SubmitButton>
      </div>
    </form>
  );
}
