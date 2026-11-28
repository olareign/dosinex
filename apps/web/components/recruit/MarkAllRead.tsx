"use client";

import { useState, useTransition } from "react";
import { markNoticesSeenAction } from "@/app/(recruit)/recruit/hiring-actions";

/** Marks every notification read. Says so beside the button. */
export function MarkAllRead({ disabled }: { disabled: boolean }) {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <span className="hr-row">
      <button
        type="button"
        className="sp-btn sp-btn--ghost"
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            const r = await markNoticesSeenAction();
            setMsg(r.ok ? (r.notice ?? "Done.") : r.error);
          })
        }
      >
        {pending ? "Saving…" : "Mark all read"}
      </button>
      {msg && (
        <span className="hr-fine" role="status">
          {msg}
        </span>
      )}
    </span>
  );
}
