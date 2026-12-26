"use client";

import { CALL_KIND, CallInput, type CallKind, type PlannedCall } from "@dosinex/recall";
import type { FromPage } from "@dosinex/recall/extension";
import { Radio, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { openCall, startCall } from "@/lib/actions";
import { desktopApp } from "@/lib/ears";
import { fieldErrors } from "@/lib/fields";
import { Refused } from "./pass";
import { When } from "./stage";
import { Field, Segments, Spinner, useJob } from "./ui";

const say = (quick: Extract<FromPage, { quick: unknown }>["quick"]) => desktopApp()?.post({ quick });

/** Start a call without leaving the one on screen. The app then listens and shows the card by itself. */
export function QuickCall({ open, planned }: { open: boolean; planned: PlannedCall | null }) {
  const box = useRef<HTMLElement>(null);
  const { busy, run } = useJob();
  const [started, setStarted] = useState(false);
  const [v, setV] = useState({ kind: "interview" as CallKind, title: "", company: "", allowed: false as boolean });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pass, setPass] = useState(false);
  // One key for one set of answers: pressing twice, or retrying after a lost reply, makes one call.
  const key = useRef("");
  const put = (part: Partial<typeof v>) => {
    key.current = "";
    setV((x) => ({ ...x, ...part }));
    setErrors({});
  };
  useEffect(() => {
    const size = new ResizeObserver(([e]) => say({ tall: Math.ceil((e!.target as HTMLElement).offsetHeight) }));
    size.observe(box.current!);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && say("close");
    addEventListener("keydown", esc);
    return () => {
      size.disconnect();
      removeEventListener("keydown", esc);
    };
  }, []);

  const refused = (r: { code?: string | undefined; message: string; fields?: Record<string, string> | undefined }) => {
    setPass(r.code === "NEED_PASS");
    setErrors(r.fields ?? { form: r.message });
  };
  const go = (c: { id: string }) => {
    setStarted(true);
    say({ open: c.id });
  };
  const start = (e: React.FormEvent) => {
    e.preventDefault();
    key.current ||= crypto.randomUUID();
    // In a hurry, the kind of call is name enough.
    const whole = { ...v, title: v.title.trim() || CALL_KIND[v.kind], key: key.current };
    const bad = fieldErrors(CallInput, whole);
    if (bad) return setErrors(bad);
    run(() => startCall(whole as CallInput), go, refused);
  };
  const startPlanned = () => {
    if (!v.allowed) return setErrors({ allowed: "Tick the box once you have checked." });
    run(() => openCall(planned!.id), go, refused);
  };
  const interview = v.kind === "interview";
  const waiting = busy || started;
  return (
    <main className="quick" ref={box}>
      <header>
        <h1>{started ? "Starting your call" : "Start a call"}</h1>
        <button type="button" className="fold" aria-label="Close" onClick={() => say("close")}>
          <X size={20} aria-hidden />
        </button>
      </header>
      {!open ? (
        <p role="status">Live calls are paused for now. They will open again soon.</p>
      ) : started ? (
        <p role="status" className="mut">
          <Spinner /> Your card shows here in a moment.
        </p>
      ) : (
        <form aria-label="Start a call" onSubmit={start} noValidate>
          {errors.form && <Refused message={errors.form} pass={pass} />}
          <div>
            <label className="check">
              <input
                type="checkbox"
                name="allowed"
                checked={v.allowed}
                onChange={(e) => put({ allowed: e.target.checked })}
                aria-invalid={errors.allowed ? true : undefined}
                aria-describedby={errors.allowed ? "allowed-e" : undefined}
              />
              <span>I have checked that notes and AI help are allowed on this call</span>
            </label>
            {errors.allowed && (
              <p className="err" id="allowed-e">
                {errors.allowed}
              </p>
            )}
          </div>
          {planned && (
            <section className="next" aria-label="Your next call">
              <p className="wrap">
                <strong>
                  {planned.title}
                  {planned.company && ` with ${planned.company}`}
                </strong>
                <br />
                <span className="mut small">
                  <When at={planned.plannedFor} />
                </span>
              </p>
              <button type="button" className="btn primary" disabled={waiting} onClick={startPlanned}>
                Start this call
              </button>
            </section>
          )}
          <Segments
            label={planned ? "Or another call" : "What kind of call"}
            value={v.kind}
            options={Object.entries(CALL_KIND) as [CallKind, string][]}
            onChange={(kind) => put({ kind })}
          />
          <Field
            label={interview ? "Job title (optional)" : "What is it about (optional)"}
            name="title"
            placeholder={interview ? "Backend engineer" : "Project update with the client"}
            value={v.title}
            max={160}
            onChange={(title) => put({ title })}
            error={errors.title}
          />
          <Field
            label={interview ? "Company (optional)" : "Who with (optional)"}
            name="company"
            placeholder="Harbour Pay"
            value={v.company}
            max={160}
            onChange={(company) => put({ company })}
            error={errors.company}
          />
          <button className={`btn ${planned ? "" : "primary"}`} type="submit" disabled={waiting}>
            {busy ? <Spinner /> : <Radio size={18} aria-hidden />} Start listening
          </button>
        </form>
      )}
    </main>
  );
}
