"use client";

import { Sparkles } from "lucide-react";
import { useActionState } from "react";
import { askAction, type AskState } from "@/app/(recruit)/recruit/actions";

/** One box for a plain-language request; the assistant turns it into the filters shown below it. */
export function AskForm({ initial, disabled }: { initial: string; disabled: boolean }) {
  const [state, action, pending] = useActionState<AskState, FormData>(askAction, {});
  return (
    <form action={action} className="rc-ask">
      <label htmlFor="q" className="rc-ask-label">
        Describe who you need
      </label>
      {state.error && (
        <p className="sp-alert" role="alert">
          {state.error}
        </p>
      )}
      <div className="rc-ask-row">
        <textarea
          id="q"
          name="q"
          className="sp-input"
          rows={2}
          maxLength={600}
          defaultValue={state.text ?? initial}
          placeholder="e.g. Mid-level backend developer in Lagos with Node.js, PostgreSQL and payment integration experience"
          disabled={disabled}
        />
        <button type="submit" className="sp-btn sp-btn--primary" disabled={pending || disabled} aria-busy={pending}>
          <Sparkles size={16} aria-hidden="true" />
          {pending ? "Searching…" : "Search"}
        </button>
      </div>
    </form>
  );
}
