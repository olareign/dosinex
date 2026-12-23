"use client";

import { InviteInput } from "@dosinex/recall/admin";
import { useState } from "react";
import { inviteToRecallAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

/** Lets someone into Recall by email, before or after they have ever opened it. */
export function GiveAccess() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState("");
  const [said, setSaid] = useState("");
  const check = () => {
    const r = InviteInput.safeParse({ email });
    const words = r.success ? "" : (r.error.issues[0]?.message ?? "Check the email.");
    setProblem(words);
    return !words;
  };
  return (
    <>
      <span className="ad-result" role="status" aria-live="polite">
        {said}
      </span>
      <Button
        variant="primary"
        onClick={() => {
          setSaid("");
          setOpen(true);
        }}
      >
        Give free access
      </Button>
      <AdminDialog
        open={open}
        title="Give free access"
        body="They open Recall with the Dosinex account that uses this email. No email is sent, so tell them yourself."
        confirmLabel="Give access"
        pendingLabel="Giving access…"
        onClose={() => {
          setOpen(false);
          setProblem("");
        }}
        onConfirm={async () => {
          if (!check()) return { ok: false, error: "Fix the email first." };
          const r = await inviteToRecallAction(email);
          if (r.ok) {
            setSaid(`${email.trim()} has access.`);
            setEmail("");
          }
          return r;
        }}
      >
        <div className="sp-field">
          <label htmlFor="recall-email">Email</label>
          <input
            id="recall-email"
            className="sp-input"
            type="email"
            inputMode="email"
            autoComplete="off"
            maxLength={254}
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (problem && InviteInput.safeParse({ email: e.target.value }).success) setProblem("");
            }}
            onBlur={() => email && check()}
            aria-invalid={!!problem || undefined}
            aria-describedby={problem ? "recall-email-problem" : undefined}
          />
          {problem && (
            <p className="ad-problem" id="recall-email-problem">
              {problem}
            </p>
          )}
        </div>
      </AdminDialog>
    </>
  );
}
