"use client";

import { Star } from "lucide-react";
import { useState, useTransition } from "react";
import { removeCandidate, saveCandidate } from "@/app/(recruit)/recruit/actions";

/** Save to / remove from the shortlist, in place. Says what happened, or what went wrong, next to the button. */
export function SaveButton({ slug, saved: initial, name }: { slug: string; saved: boolean; name: string }) {
  const [saved, setSaved] = useState(initial);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      const result = saved ? await removeCandidate(slug) : await saveCandidate(slug);
      if (result.ok) {
        setSaved(!saved);
        setMessage({ text: result.notice ?? "", error: false });
      } else {
        setMessage({ text: result.error, error: true });
      }
    });
  return (
    <span className="rc-save">
      <button
        type="button"
        className={`sp-btn ${saved ? "sp-btn--primary" : "sp-btn--ghost"}`}
        onClick={toggle}
        disabled={pending}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${name} from shortlist` : `Save ${name} to shortlist`}
      >
        <Star size={16} aria-hidden="true" fill={saved ? "currentColor" : "none"} />
        {pending ? "Saving…" : saved ? "Saved" : "Save"}
      </button>
      {message?.text && (
        <span className={message.error ? "rc-save-msg rc-save-msg--error" : "rc-save-msg"} role="status">
          {message.text}
        </span>
      )}
    </span>
  );
}
