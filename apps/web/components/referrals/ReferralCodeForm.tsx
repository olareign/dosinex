"use client";

import { useActionState } from "react";
import { saveCodeAction, type CodeState } from "@/app/(admin)/dashboard/referrals/actions";
import { Field, fieldDescribedBy } from "@/components/sp/Field";
import { SubmitButton } from "@/components/sp/SubmitButton";

const HINT = "4 to 20 letters, numbers or hyphens. You can change it until someone joins with it.";

export function ReferralCodeForm({ code, fixed }: { code: string | null; fixed: boolean }) {
  const [state, action] = useActionState<CodeState, FormData>(saveCodeAction, {});
  if (fixed && code) return <p className="ref-code">{code.toUpperCase()}</p>;
  return (
    <form action={action} noValidate className="ref-form">
      <Field id="ref-own" label="Your referral code" hint={HINT} error={state.error}>
        <input
          id="ref-own"
          name="code"
          className="sp-input ref-input"
          maxLength={20}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="ada-builds"
          key={code}
          defaultValue={state.value ?? code ?? ""}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={fieldDescribedBy("ref-own", { hint: HINT, error: state.error })}
        />
      </Field>
      <SubmitButton pendingLabel="Saving…">{code ? "Change code" : "Save code"}</SubmitButton>
      {state.saved && (
        <p className="ref-note" role="status">
          Saved. Your code is ready to share.
        </p>
      )}
    </form>
  );
}
