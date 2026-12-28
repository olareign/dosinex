"use client";

import { Check, CircleAlert, CircleCheck, Copy } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/sp/Button";
import { inWords, type Outcome } from "@/lib/admin-outcome";

const Tell = createContext<(outcome: Outcome) => void>(() => {
  throw new Error("StatusProvider is missing, so the result of this action cannot be shown.");
});
/** Says how an action ended, in the console's one status pop-up. */
export const useStatus = () => useContext(Tell);

/** Lives in the console's layout, so it stays when the page refreshes, a row disappears or another page opens. */
export function StatusProvider({ children }: { children: ReactNode }) {
  const [last, setLast] = useState<Outcome | null>(null);
  const tell = useCallback((outcome: Outcome) => setLast(outcome), []);
  return (
    <Tell value={tell}>
      {children}
      <StatusDialog outcome={last} onClose={() => setLast(null)} />
    </Tell>
  );
}

export function StatusDialog({ outcome, onClose }: { outcome: Outcome | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (outcome && !dialog?.open) dialog?.showModal();
    if (!outcome && dialog?.open) dialog.close();
  }, [outcome]);
  const { title, text } = inWords(outcome ?? { ok: true });
  const ok = outcome?.ok !== false;
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <dialog
      ref={ref}
      className="cms-dialog ad-dialog ad-status"
      data-ok={ok}
      role="alertdialog"
      aria-labelledby="ad-status-title"
      aria-describedby="ad-status-text"
      onClose={onClose}
      // The dialog itself is only pressed outside its box: its content covers the rest.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {outcome && (
        <div>
          <Icon size={44} strokeWidth={1.75} aria-hidden="true" />
          <h2 id="ad-status-title">{title}</h2>
          <p id="ad-status-text">{text}</p>
          {outcome.link && <CopyLink link={outcome.link} />}
          <Button variant="primary" onClick={onClose} autoFocus>
            {ok ? "OK" : "Close"}
          </Button>
        </div>
      )}
    </dialog>
  );
}

/** A link the admin has to pass on by hand. */
export function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  return (
    <>
      <span className="ad-said-link">
        <input
          className="sp-input"
          readOnly
          value={link}
          aria-label="Invitation link"
          onFocus={(e) => e.target.select()}
        />
        <Button
          icon={copied === "yes" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          onClick={() =>
            void navigator.clipboard.writeText(link).then(
              () => setCopied("yes"),
              () => setCopied("no"),
            )
          }
        >
          {copied === "yes" ? "Copied" : "Copy link"}
        </Button>
      </span>
      {copied === "no" && (
        <span className="ad-problem" role="alert">
          It could not be copied. Select the link and copy it yourself.
        </span>
      )}
    </>
  );
}
