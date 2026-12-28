"use client";

import { Eye, EyeOff, LoaderCircle, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useId, useState, useSyncExternalStore, useTransition } from "react";
import type { Result } from "@/lib/result";
import { useFeedback } from "./feedback";

export const Spinner = () => <LoaderCircle size={18} className="spin" aria-hidden />;

/** Runs an action with a busy state. A failure is always said out loud; nothing fails silently. */
export function useJob() {
  const [busy, start] = useTransition();
  const { toast } = useFeedback();
  const run = useCallback(
    <T,>(
      job: () => Promise<Result<T>>,
      done?: (data: T) => void,
      failed?: (r: Extract<Result, { ok: false }>) => void,
    ) =>
      start(async () => {
        try {
          const r = await job();
          if (r.ok) done?.(r.data);
          else if (failed) failed(r);
          else toast(r.message, true);
        } catch (err) {
          // Next signals a redirect by throwing; let it through.
          if (
            typeof (err as { digest?: unknown }).digest === "string" &&
            (err as { digest: string }).digest.startsWith("NEXT_")
          )
            throw err;
          const message = "That did not go through. Check your connection and try again.";
          if (failed) failed({ ok: false, code: "OFFLINE", message });
          else toast(message, true);
        }
      }),
    [toast],
  );
  return { busy, run };
}

export function Field(p: {
  label: string;
  name: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  max?: number;
  area?: boolean;
  rows?: number;
  type?: "text" | "email" | "password" | "datetime-local";
  autoComplete?: string;
  /** Numbers only, so a phone shows its number keys. */
  digits?: boolean;
  onLeave?: () => void;
}) {
  const id = useId();
  const [seen, setSeen] = useState(false);
  const secret = p.type === "password";
  const common = {
    id,
    name: p.name,
    className: "input",
    placeholder: p.placeholder,
    value: p.value,
    maxLength: p.max,
    onBlur: p.onLeave,
    "aria-invalid": p.error ? true : undefined,
    "aria-describedby": p.error ? `${id}-e` : p.hint ? `${id}-h` : undefined,
  };
  return (
    <div className="field">
      <label htmlFor={id}>{p.label}</label>
      {p.area ? (
        <textarea {...common} rows={p.rows} onChange={(e) => p.onChange(e.target.value)} />
      ) : (
        <span className={secret ? "secret" : undefined}>
          <input
            {...common}
            type={secret && seen ? "text" : p.type}
            autoComplete={p.autoComplete}
            inputMode={p.digits ? "numeric" : undefined}
            {...((secret || p.type === "email") && { autoCapitalize: "none", spellCheck: false })}
            onChange={(e) => p.onChange(e.target.value)}
          />
          {secret && (
            <button
              type="button"
              aria-label={seen ? "Hide the password" : "Show the password"}
              aria-pressed={seen}
              onClick={() => setSeen(!seen)}
            >
              {seen ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
            </button>
          )}
        </span>
      )}
      {p.error ? (
        <p className="err" id={`${id}-e`}>
          {p.error}
        </p>
      ) : (
        p.hint && (
          <p className="mut small" id={`${id}-h`}>
            {p.hint}
          </p>
        )
      )}
    </div>
  );
}

export function Segments<T extends string>({
  label,
  hidden,
  value,
  options,
  onChange,
}: {
  label: string;
  /** The label is only read out, where the choices say enough. */
  hidden?: boolean;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      {!hidden && <span className="label">{label}</span>}
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

const watchTheme = (cb: () => void) => {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => o.disconnect();
};
export function ThemeButton({ className = "btn icon" }: { className?: string }) {
  const dark = useSyncExternalStore(
    watchTheme,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
  return (
    <button
      type="button"
      className={className}
      aria-label={dark ? "Use light colours" : "Use dark colours"}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("recall-theme", next);
        } catch {
          // Private windows may refuse storage; the choice then lasts until the page closes.
        }
      }}
    >
      {dark ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
    </button>
  );
}

/** "Today", "Yesterday" or "12 Dec", in the reader's own time zone. */
export function Day({ at }: { at: string }) {
  const [text, setText] = useState(() => at.slice(0, 10));
  useEffect(() => {
    const d = new Date(at);
    const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const ago = Math.round((midnight(new Date()) - midnight(d)) / 86_400_000);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows the reader's time zone
    setText(
      ago === 0
        ? "Today"
        : ago === 1
          ? "Yesterday"
          : new Intl.DateTimeFormat("en-GB", {
              day: "numeric",
              month: "short",
              ...(ago > 300 && { year: "numeric" }),
            }).format(d),
    );
  }, [at]);
  return <time dateTime={at}>{text}</time>;
}
/** The day and the time, in the reader's own time zone. */
export function Moment({ at }: { at: string }) {
  const [text, setText] = useState(() => at.slice(0, 10));
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows the reader's time zone
    setText(
      new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(at)),
    );
  }, [at]);
  return <time dateTime={at}>{text}</time>;
}
