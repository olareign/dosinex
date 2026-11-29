"use client";

import { useState, useTransition } from "react";
import { showBadgeAction } from "@/app/(admin)/dashboard/assessments/practice-actions";

/** Show or hide one "Skill checked" badge on the person's page. Hidden until they choose. */
export function BadgeToggle({ inviteId, shown }: { inviteId: string; shown: boolean }) {
  const [on, setOn] = useState(shown);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <span style={{ display: "grid", gap: 4, justifyItems: "end" }}>
      <label className="hr-check">
        <input
          type="checkbox"
          checked={on}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            start(async () => {
              const r = await showBadgeAction(inviteId, next);
              if (!r.ok) {
                setOn(!next);
                setError(r.error ?? "That did not save. Try again.");
              } else setError("");
            });
          }}
        />
        {pending ? "Saving…" : on ? "Shown on your page" : "Show on your page"}
      </label>
      {error && (
        <span className="hr-field-err" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
