"use client";

import { Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { markAction, suggestAction } from "@/app/(recruit)/recruit/hiring-actions";

/** The recruiter's mark for one answer. An AI suggestion pre-fills it; nothing counts until "Confirm" is pressed. */
export function MarkForm({
  inviteId,
  itemId,
  max,
  current,
  suggested,
  canSuggest,
}: {
  inviteId: string;
  itemId: string;
  max: number;
  current: number | null;
  suggested: number | null;
  canSuggest: boolean;
}) {
  const [points, setPoints] = useState<string>(String(current ?? suggested ?? ""));
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const confirm = () =>
    start(async () => {
      const r = await markAction(inviteId, itemId, points, comment);
      setMsg(r.ok ? { text: r.notice ?? "Saved.", error: false } : { text: r.error, error: true });
    });
  const ask = () =>
    start(async () => {
      const r = await suggestAction(inviteId, itemId);
      setMsg(r.ok ? { text: r.notice ?? "", error: false } : { text: r.error, error: true });
    });
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="hr-row">
        <label className="hr-field" style={{ gridAutoFlow: "column", alignItems: "center" }}>
          Your mark
          <input
            className="sp-input"
            type="number"
            inputMode="decimal"
            min={0}
            max={max}
            step={0.5}
            value={points}
            onChange={(e) => setPoints(e.target.value)}
            style={{ width: 90 }}
            placeholder={`0–${max}`}
          />
          <span className="hr-muted">of {max}</span>
        </label>
        <input
          className="sp-input"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={500}
          placeholder="Comment, only you see it"
          aria-label="Comment, only you see it"
          style={{ flex: 1, minWidth: 180 }}
        />
        <button type="button" className="sp-btn sp-btn--primary" onClick={confirm} disabled={pending || points === ""}>
          {pending ? "Saving…" : current !== null ? "Change mark" : `Confirm ${points || ""}`.trim()}
        </button>
        {canSuggest && suggested === null && (
          <button type="button" className="sp-btn sp-btn--ghost" onClick={ask} disabled={pending}>
            <Sparkles size={15} aria-hidden="true" /> Suggest a mark
          </button>
        )}
      </div>
      {msg && (
        <span className={msg.error ? "hr-field-err" : "hr-fine"} role="status">
          {msg.text}
        </span>
      )}
    </div>
  );
}
