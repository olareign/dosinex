"use client";

import { useState, useTransition } from "react";
import { extendAction } from "@/app/(recruit)/recruit/hiring-actions";

/** Gives one person more time, with a reason that is kept on their record (for example, accessibility). */
export function ExtraTime({ inviteId, name, given }: { inviteId: string; name: string; given: number }) {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState("15");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const give = () =>
    start(async () => {
      const r = await extendAction(inviteId, minutes, reason);
      setMsg({ text: r.ok ? (r.notice ?? "Done.") : r.error, error: !r.ok });
      if (r.ok) setOpen(false);
    });
  return (
    <span className="xt">
      <button
        type="button"
        className="sp-btn sp-btn--ghost hr-sm"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {given ? `Extra time · +${given} min` : "Give extra time"}
      </button>
      {open && (
        <div className="xt-pop" role="dialog" aria-label={`Extra time for ${name}`}>
          <b>Extra time for {name}</b>
          <label className="ft-lbl">
            Minutes
            <select className="sp-input" value={minutes} onChange={(e) => setMinutes(e.target.value)}>
              {[5, 10, 15, 30, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          </label>
          <label className="ft-lbl">
            Reason, kept on their record
            <input
              className="sp-input"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Accessibility, or a power cut"
            />
          </label>
          <div className="ft-two">
            <button type="button" className="sp-btn sp-btn--ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className="sp-btn sp-btn--primary" onClick={give} disabled={pending}>
              {pending ? "Saving…" : "Give time"}
            </button>
          </div>
        </div>
      )}
      {msg && (
        <span className={msg.error ? "hr-field-err" : "hr-fine"} role={msg.error ? "alert" : "status"}>
          {msg.text}
        </span>
      )}
    </span>
  );
}
