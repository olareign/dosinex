"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { claimAction, type CodeState } from "@/app/(admin)/dashboard/referrals/actions";
import { Button } from "@/components/sp/Button";
import { Field, fieldDescribedBy } from "@/components/sp/Field";
import { SubmitButton } from "@/components/sp/SubmitButton";

const DAY = 86_400;

/** Asks someone who joined before referrals existed who referred them. "Not now" asks again in a week. */
export function AskReferrer({ cookie }: { cookie: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState<CodeState, FormData>(claimAction, {});
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done && ref.current && !ref.current.open) ref.current.showModal();
  }, [done]);

  const close = (days: number) => {
    document.cookie = `${cookie}; path=/; max-age=${days * DAY}; samesite=lax`;
    setDone(true);
    ref.current?.close();
  };

  if (done) return null;
  return (
    <dialog
      ref={ref}
      className="cms-dialog"
      aria-labelledby="ask-ref-title"
      onCancel={(e) => {
        e.preventDefault();
        close(state.saved ? 365 : 7);
      }}
    >
      {state.saved ? (
        <>
          <h2 id="ask-ref-title">Thank you</h2>
          <p>We have recorded who referred you.</p>
          <div className="cms-dialog-actions">
            <Button variant="primary" onClick={() => close(365)}>
              Done
            </Button>
          </div>
        </>
      ) : (
        <form action={action} noValidate>
          <h2 id="ask-ref-title">Who referred you?</h2>
          <p>If someone told you about Dosinex, enter their referral code so they get their reward.</p>
          <Field id="ask-ref" label="Their referral code" error={state.error}>
            <input
              id="ask-ref"
              name="code"
              className="sp-input"
              maxLength={20}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="ada-builds"
              defaultValue={state.value}
              aria-invalid={state.error ? true : undefined}
              aria-describedby={fieldDescribedBy("ask-ref", { error: state.error })}
            />
          </Field>
          <button type="button" className="ref-nobody" onClick={() => close(365)}>
            Nobody referred me
          </button>
          <div className="cms-dialog-actions">
            <Button onClick={() => close(7)}>Not now</Button>
            <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
          </div>
        </form>
      )}
    </dialog>
  );
}
