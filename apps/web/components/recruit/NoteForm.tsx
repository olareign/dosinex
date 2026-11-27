"use client";

import { useState, useTransition } from "react";
import { saveCandidate } from "@/app/(recruit)/recruit/actions";

/** A private note on a saved candidate. Only the recruiter sees it. */
export function NoteForm({ slug, note }: { slug: string; note: string }) {
  const [value, setValue] = useState(note);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const dirty = value !== note;
  return (
    <form
      className="rc-note"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveCandidate(slug, value);
          setStatus(r.ok ? { text: "Note saved.", error: false } : { text: r.error, error: true });
        });
      }}
    >
      <label className="sp-visually-hidden" htmlFor={`note-${slug}`}>
        Note
      </label>
      <textarea
        id={`note-${slug}`}
        className="sp-input"
        rows={2}
        maxLength={500}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setStatus(null);
        }}
        placeholder="e.g. Strong on payments; ask about notice period"
      />
      {(dirty || status) && (
        <span className="rc-note-row">
          {dirty && (
            <button type="submit" className="sp-btn sp-btn--ghost" disabled={pending}>
              {pending ? "Saving…" : "Save note"}
            </button>
          )}
          {status && (
            <span className={status.error ? "rc-save-msg rc-save-msg--error" : "rc-save-msg"} role="status">
              {status.text}
            </span>
          )}
        </span>
      )}
    </form>
  );
}
