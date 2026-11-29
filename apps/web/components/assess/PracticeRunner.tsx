"use client";

import { Check, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { submitPracticeAction, type PracticeOutcome } from "@/app/(admin)/dashboard/assessments/practice-actions";
import type { AnswerValue } from "@/content/assessments";

/*
 * A practice test on one page: answer, check, see what was right with the right answer beside it, try again. No timer
 * and no recording; the result is only for the person.
 */

type Q = { id: string; kind: string; prompt: string; options: string[]; right: string };

export function PracticeRunner({ setId, title, questions }: { setId: string; title: string; questions: Q[] }) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [out, setOut] = useState<PracticeOutcome | null>(null);
  const [pending, start] = useTransition();
  const done = out?.ok ? out : null;
  const set = (id: string, v: AnswerValue) => !done && setAnswers((a) => ({ ...a, [id]: v }));
  const choice = (id: string) => {
    const v = answers[id];
    return v && "choice" in v ? v.choice : [];
  };
  return (
    <div style={{ display: "grid", gap: 14 }}>
      {done && (
        <div className={`hr-card hr-pad ${done.score === done.max ? "tone-done" : "tone-info"}`} role="status">
          <b>
            {done.score} of {done.max} right
          </b>
          <span className="hr-fine">
            Practice results are only for you. They are not shown to hiring teams and do not earn badges.
          </span>
        </div>
      )}
      {out && !out.ok && (
        <p className="hr-error" role="alert">
          {out.error}
        </p>
      )}
      {questions.map((q, k) => {
        const row = done?.rows.find((r) => r.id === q.id);
        return (
          <section key={q.id} className="hr-card hr-pad" aria-labelledby={`pq-${q.id}`}>
            <span className="hr-fine">
              Question {k + 1} of {questions.length}
            </span>
            <b id={`pq-${q.id}`} style={{ whiteSpace: "pre-wrap" }}>
              {q.prompt}
            </b>
            {(q.kind === "single" || q.kind === "multi") &&
              q.options.map((o, i) => {
                const on = choice(q.id).includes(i);
                return (
                  <label key={i} className="ax-opt" aria-checked={on}>
                    <input
                      type={q.kind === "single" ? "radio" : "checkbox"}
                      name={`p-${q.id}`}
                      checked={on}
                      disabled={Boolean(done)}
                      onChange={() =>
                        set(q.id, {
                          choice:
                            q.kind === "single" ? [i] : on ? choice(q.id).filter((x) => x !== i) : [...choice(q.id), i],
                        })
                      }
                    />
                    {o}
                  </label>
                );
              })}
            {q.kind === "truefalse" &&
              [true, false].map((t) => {
                const v = answers[q.id];
                const on = Boolean(v && "truth" in v && v.truth === t);
                return (
                  <label key={String(t)} className="ax-opt" aria-checked={on}>
                    <input
                      type="radio"
                      name={`p-${q.id}`}
                      checked={on}
                      disabled={Boolean(done)}
                      onChange={() => set(q.id, { truth: t })}
                    />
                    {t ? "True" : "False"}
                  </label>
                );
              })}
            {q.kind === "number" && (
              <input
                className="sp-input"
                type="number"
                inputMode="decimal"
                step="any"
                style={{ maxWidth: 240, fontSize: 16 }}
                placeholder="Your answer"
                disabled={Boolean(done)}
                onChange={(e) => set(q.id, { number: e.target.value === "" ? null : Number(e.target.value) })}
              />
            )}
            {q.kind === "gap" && (
              <input
                className="sp-input"
                style={{ fontSize: 16 }}
                maxLength={200}
                placeholder="Your answer"
                disabled={Boolean(done)}
                onChange={(e) => set(q.id, { text: e.target.value })}
              />
            )}
            {row && (
              <span
                className={`hr-st ${row.right ? "hr-st--submitted" : "hr-st--replied"}`}
                style={{ justifySelf: "start" }}
              >
                {row.right ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}
                {row.right ? "Right" : `Not quite. The answer: ${q.right}`}
              </span>
            )}
          </section>
        );
      })}
      <div className="hr-row">
        {done ? (
          <>
            <button
              type="button"
              className="sp-btn sp-btn--primary"
              onClick={() => {
                setOut(null);
                setAnswers({});
              }}
            >
              <RotateCcw size={15} aria-hidden="true" /> Try again
            </button>
            <Link href="/dashboard/assessments" className="sp-btn sp-btn--ghost">
              Back to assessments
            </Link>
          </>
        ) : (
          <button
            type="button"
            className="sp-btn sp-btn--primary"
            disabled={pending}
            onClick={() => start(async () => setOut(await submitPracticeAction(setId, answers)))}
          >
            {pending ? "Checking…" : `Check my answers to ${title}`}
          </button>
        )}
      </div>
    </div>
  );
}
