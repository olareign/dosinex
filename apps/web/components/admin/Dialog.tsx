"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/sp/Button";
import { attempt, type Outcome } from "@/lib/admin-outcome";
import { useStatus } from "./Status";

/**
 * The console's one dialog: says what is about to happen, starts on Cancel, and for risky changes asks for a fresh code
 * from the authenticator app as the last field. The status pop-up then says how it ended. This one stays open behind it
 * when something is refused, with what was typed, and closes only once the change is made. Focus trap, Escape and the inert page behind come from the native <dialog>.
 */
export function AdminDialog({
  open,
  title,
  body,
  confirmLabel,
  pendingLabel = "Working…",
  danger,
  askCode,
  wide,
  children,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  danger?: boolean;
  /** Ask for a 6-digit code and pass it to `onConfirm`. */
  askCode?: boolean;
  wide?: boolean;
  /** Extra fields, shown above the code. */
  children?: ReactNode;
  onConfirm: (code: string) => Promise<Outcome>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const tell = useStatus();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => {
    setCode("");
    setError(null);
    onClose();
  };
  const submit = () => {
    if (askCode && !/^\d{6}$/.test(code)) return setError("Type all 6 digits from your app.");
    start(async () => {
      setError(null);
      const result = await attempt(() => onConfirm(code));
      if (!result.here) tell(result);
      if (result.ok) {
        setCode("");
        onClose();
      } else {
        setCode("");
        setError(result.error ?? "That didn't work. Try again.");
      }
    });
  };

  return (
    <dialog
      ref={ref}
      className={wide ? "cms-dialog ad-dialog ad-dialog--wide" : "cms-dialog ad-dialog"}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => pending && e.preventDefault()}
      onClose={() => open && close()}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 id={`${id}-title`}>{title}</h2>
        {body && <p>{body}</p>}
        {children}
        {askCode && (
          <div className="sp-field">
            <label htmlFor={`${id}-code`}>Code from your authenticator app</label>
            <CodeInput
              id={`${id}-code`}
              value={code}
              onChange={setCode}
              describedBy={error ? `${id}-error` : undefined}
            />
          </div>
        )}
        {error && (
          <p id={`${id}-error`} className="ad-error" role="alert">
            {error}
          </p>
        )}
        <div className="cms-dialog-actions">
          <Button onClick={close} disabled={pending} autoFocus>
            Cancel
          </Button>
          <Button type="submit" variant="primary" className={danger ? "ad-danger-solid" : undefined} disabled={pending}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Six digits. Opens the number pad, lets phones fill the code in, and drops anything that is not a digit. */
export function CodeInput({
  id,
  value,
  onChange,
  describedBy,
  name,
  big,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  describedBy?: string;
  name?: string;
  big?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <input
      id={id}
      name={name}
      className={big ? "sp-input ad-code ad-code--big" : "sp-input ad-code"}
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      aria-describedby={describedBy}
      aria-invalid={describedBy ? true : undefined}
      autoFocus={autoFocus}
      required
    />
  );
}
