"use client";

import { Check, TriangleAlert } from "lucide-react";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/* Messages whose place is not on screen (toasts), and the one dialog that asks before anything that matters. */

type Ask = { title: string; body: string; yes: string; danger?: boolean };
type Toast = { id: number; text: string; bad: boolean };
const Ctx = createContext<{
  toast: (text: string, bad?: boolean) => void;
  confirm: (ask: Ask) => Promise<boolean>;
} | null>(null);

export function useFeedback() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFeedback needs <Feedback>");
  return v;
}

export function Feedback({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ask, setAsk] = useState<Ask | null>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const next = useRef(0);

  const toast = useCallback((text: string, bad = false) => {
    const id = ++next.current;
    setToasts((t) => [...t.slice(-2), { id, text, bad }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), bad ? 8000 : 4500);
  }, []);
  const close = useCallback((yes: boolean) => {
    answer.current?.(yes);
    answer.current = null;
    dialog.current?.close();
    setAsk(null);
  }, []);
  const confirm = useCallback((a: Ask) => {
    answer.current?.(false);
    setAsk(a);
    return new Promise<boolean>((resolve) => (answer.current = resolve));
  }, []);

  useEffect(() => {
    if (ask && !dialog.current?.open) dialog.current?.showModal();
  }, [ask]);
  // Moving to another page is a "no".
  useEffect(() => () => answer.current?.(false), [path]);

  return (
    <Ctx value={{ toast, confirm }}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="ask-title"
        onCancel={(e) => {
          e.preventDefault();
          close(false);
        }}
        onClick={(e) => e.target === dialog.current && close(false)}
      >
        {ask && (
          <div className="stack">
            <h2 id="ask-title">{ask.title}</h2>
            <p className="mut">{ask.body}</p>
            <div className="btns">
              <button type="button" className="btn" autoFocus onClick={() => close(false)}>
                Cancel
              </button>
              <button type="button" className={`btn primary ${ask.danger ? "danger" : ""}`} onClick={() => close(true)}>
                {ask.yes}
              </button>
            </div>
          </div>
        )}
      </dialog>
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.bad ? <TriangleAlert size={19} aria-hidden /> : <Check size={19} aria-hidden />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </Ctx>
  );
}
