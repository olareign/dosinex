"use client";

import { useState, useTransition } from "react";
import { noteMemberAction } from "@/app/(recruit)/recruit/hiring-actions";

/** A private note on one person in one role. Only the recruiter sees it. */
export function MemberNote({
  roleId,
  slug,
  role,
  initial,
}: {
  roleId: string;
  slug: string;
  role: string;
  initial: string;
}) {
  const [text, setText] = useState(initial);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="ft-note">
      <label>
        <b>{role}</b>
        <textarea
          className="sp-input"
          rows={3}
          maxLength={500}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Strong on IFRS 16; ask about notice period"
        />
      </label>
      <div className="hr-row">
        <button
          type="button"
          className="sp-btn sp-btn--ghost"
          disabled={pending || text === initial}
          onClick={() =>
            start(async () => {
              const r = await noteMemberAction(roleId, slug, text);
              setMsg({ text: r.ok ? (r.notice ?? "Saved.") : r.error, error: !r.ok });
            })
          }
        >
          {pending ? "Saving…" : "Save note"}
        </button>
        {msg && (
          <span className={msg.error ? "hr-field-err" : "hr-fine"} role={msg.error ? "alert" : "status"}>
            {msg.text}
          </span>
        )}
      </div>
    </div>
  );
}
