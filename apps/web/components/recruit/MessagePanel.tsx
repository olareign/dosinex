"use client";

import { Sparkles } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { draftMessageAction, sendMessageAction, type MessageState } from "@/app/(recruit)/recruit/actions";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";

/**
 * Contact: describe the opportunity, optionally let the assistant draft a first message, edit it, then send. Nothing
 * is sent until the recruiter presses Send and confirms. The professional replies by email if they choose to.
 */
export function MessagePanel({ slug, firstName }: { slug: string; firstName: string }) {
  const [state, action, sending] = useActionState<MessageState, FormData>(sendMessageAction, {});
  const [opportunity, setOpportunity] = useState("");
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [drafting, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);

  const draft = () =>
    start(async () => {
      setDraftNote(null);
      const result = await draftMessageAction(slug, opportunity);
      if (result.ok && result.value) {
        if (box.current) box.current.value = result.value.message;
        setDraftNote(
          result.value.by === "ai"
            ? "Drafted by AI. Read it, edit anything that is not right, then send."
            : "A starting message. Edit it before you send.",
        );
      } else setDraftNote(result.ok ? null : result.error);
    });

  if (state.sent) {
    return (
      <section className="rc-block" aria-labelledby="msg-title">
        <h2 id="msg-title">Message sent</h2>
        <p role="status">
          {firstName} has your message and your email address. If they&apos;re interested, they&apos;ll reply to you
          directly.
        </p>
      </section>
    );
  }

  return (
    <section className="rc-block rc-message" aria-labelledby="msg-title">
      <h2 id="msg-title">Contact {firstName}</h2>
      <label className="rc-field">
        <span>The opportunity (optional, helps the draft)</span>
        <input
          className="sp-input"
          value={opportunity}
          onChange={(e) => setOpportunity(e.target.value)}
          maxLength={1000}
          placeholder="e.g. Backend lead for a payments startup, remote, ₦1.2m/month"
        />
      </label>
      <button type="button" className="sp-btn sp-btn--ghost" onClick={draft} disabled={drafting} aria-busy={drafting}>
        <Sparkles size={16} aria-hidden="true" />
        {drafting ? "Drafting…" : "Draft a message"}
      </button>
      {draftNote && (
        <p className="rc-dim" role="status">
          {draftNote}
        </p>
      )}
      <form ref={form} action={action}>
        <input type="hidden" name="slug" value={slug} />
        {state.error && (
          <p className="sp-alert" role="alert">
            {state.error}
          </p>
        )}
        <label className="rc-field">
          <span>Message</span>
          <textarea
            ref={box}
            name="message"
            className="sp-input"
            rows={8}
            maxLength={4000}
            required
            defaultValue={state.message}
            placeholder={`Hi ${firstName}, I came across your profile…`}
          />
        </label>
        <button
          type="button"
          className="sp-btn sp-btn--primary"
          disabled={sending}
          aria-busy={sending}
          onClick={() => {
            if (form.current?.reportValidity()) setAsking(true);
          }}
        >
          {sending ? "Sending…" : "Send message"}
        </button>
      </form>
      <ConfirmDialog
        open={asking}
        title={`Send this message to ${firstName}?`}
        body="They'll see your name, company and email address, and can reply to you directly."
        confirmLabel="Send"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          form.current?.requestSubmit();
        }}
      />
    </section>
  );
}
