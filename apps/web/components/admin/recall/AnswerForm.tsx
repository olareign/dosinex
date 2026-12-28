"use client";

import { passTier, sayLines, sayParts } from "@dosinex/recall";
import {
  ANSWER_CHOICE,
  ANSWER_CHOICES,
  answerCents,
  answerCentsAnHour,
  type AnswerChoice,
  modelName,
  type RecallSettings,
  type TriedAnswer,
} from "@dosinex/recall/admin";
import { useState, useTransition } from "react";
import { saveRecallSettingsAction, tryRecallAnswerAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
/** One answer costs less than a cent or two, so it needs more places. */
const small = (cents: number) => `$${(cents / 100).toFixed(4)}`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const QUESTIONS = [
  "Tell me about a time something you built broke. What did you do?",
  "How would you stop two people booking the same seat at the same moment?",
];

/** Which AI writes the answers on live calls, with what each choice costs. The people on calls never see this. */
export function AnswerForm({ saved, version }: { saved: RecallSettings; version: number }) {
  const [choice, setChoice] = useState<AnswerChoice>(saved.answers);
  const [open, setOpen] = useState(false);
  const pass = saved.passes[0];
  const tier = pass ? passTier(pass.days) : null;
  const changed = choice !== saved.answers;
  const { label, about, reply, good, watch, questions, screens } = ANSWER_CHOICE[choice];
  const hour = answerCentsAnHour(choice);
  return (
    <div className="adr-ai">
      <form
        className="adr-ai-list"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) setOpen(true);
        }}
      >
        <fieldset>
          <legend className="sp-visually-hidden">AI for live answers</legend>
          {ANSWER_CHOICES.map((c) => (
            <label key={c} className="adr-choice">
              <input type="radio" name="answers" value={c} checked={choice === c} onChange={() => setChoice(c)} />
              <span>
                <b>{ANSWER_CHOICE[c].label}</b>
                {saved.answers === c && <em>In use</em>}
                <small>
                  {ANSWER_CHOICE[c].start}, {dollars(answerCentsAnHour(c))} an hour
                </small>
              </span>
            </label>
          ))}
        </fieldset>
        <Button type="submit" variant="primary" disabled={!changed}>
          Save choice
        </Button>
      </form>
      <section className="adr-ai-more" aria-label={`About ${label}`}>
        <div>
          <h2>{label}</h2>
          <p>{about}</p>
        </div>
        <dl className="adr-facts">
          <div>
            <dt>What is said</dt>
            <dd>{modelName(questions)}</dd>
            <dd>{small(answerCents(questions))} an answer</dd>
          </div>
          <div>
            <dt>Screenshots and code</dt>
            <dd>{modelName(screens)}</dd>
            <dd>{small(answerCents(screens))} an answer</dd>
          </div>
          <div>
            <dt>One hour of calls</dt>
            <dd>{dollars(hour)}</dd>
            <dd>{pass && `${dollars(hour * pass.liveHours)} for a full ${tier} pass`}</dd>
          </div>
        </dl>
        <dl className="adr-notes">
          <dt>What people notice</dt>
          <dd>{reply}</dd>
          <dt>Good for</dt>
          <dd>{good}</dd>
          <dt>Watch out for</dt>
          <dd>{watch}</dd>
        </dl>
        <Trial key={choice} choice={choice} />
        <p className="ad-note">
          Costs are estimates of what the AI service charges, for about 50 answers an hour. Listening is extra.
          {pass && ` ${tier} has ${pass.liveHours} live hours and sells at $${pass.usdCents / 100}.`}
        </p>
      </section>
      <AdminDialog
        open={open}
        title={`Use ${label} for live answers?`}
        body={`${about} About ${dollars(hour)} for an hour of calls, instead of ${dollars(answerCentsAnHour(saved.answers))}.`}
        confirmLabel="Save"
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => saveRecallSettingsAction({ ...saved, answers: choice }, version, code)}
      />
    </div>
  );
}

/** Asks the chosen AI a question for real, by the same rules as on a call. */
function Trial({ choice }: { choice: AnswerChoice }) {
  const [question, setQuestion] = useState(QUESTIONS[0]!);
  const [tried, setTried] = useState<TriedAnswer | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, run] = useTransition();
  const ask = () =>
    run(async () => {
      setProblem("");
      try {
        const r = await tryRecallAnswerAction({ choice, question });
        if (r.ok) setTried(r.tried);
        else setProblem(r.error);
      } catch {
        setProblem("No answer came back. Check your connection and try again.");
      }
    });
  return (
    <form
      className="adr-try"
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) ask();
      }}
    >
      <h3>Try it</h3>
      <p className="ad-note">
        Ask what an interviewer might say. The answer is for a made-up senior software engineer.
      </p>
      <div className="adr-try-ask">
        <input
          className="sp-input"
          aria-label="Question to try"
          placeholder="Type a question"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button type="submit" aria-disabled={busy}>
          {busy ? "Answering…" : "Ask"}
        </Button>
      </div>
      <button
        type="button"
        className="adr-try-other"
        onClick={() => setQuestion((q) => (q === QUESTIONS[0] ? QUESTIONS[1]! : QUESTIONS[0]!))}
      >
        Use another example
      </button>
      <div aria-live="polite">
        {problem && <p className="adr-try-bad">{problem}</p>}
        {tried && !busy && !problem && (
          <div className="adr-tried">
            {sayLines(tried.say).map(({ text, bullet }, i) => (
              <p key={i} data-bullet={bullet}>
                {sayParts(text).map(({ text: t, key }, n) => (key ? <b key={n}>{t}</b> : t))}
              </p>
            ))}
            <p className="ad-note">
              {tried.model}. First sentence after {seconds(tried.firstMs)}, all of it after {seconds(tried.allMs)}. This
              answer cost {small(tried.costMicros / 10_000)}.
            </p>
          </div>
        )}
      </div>
    </form>
  );
}
