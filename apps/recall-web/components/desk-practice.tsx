"use client";

import { AnswerInput, ANSWER_MAX, coveredIn, type Feedback, PART_LABEL, PARTS, type Practice } from "@dosinex/recall";
import { Mic } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAloud } from "@/lib/aloud";
import { fieldErrors } from "@/lib/fields";
import { answerLive } from "@/lib/live";
import { useSpeech } from "@/lib/speech";
import { clock } from "@/lib/words";
import { Field, Spinner, useJob } from "./ui";

const WAVE = [8, 16, 24, 14, 20, 10, 26, 12, 18, 8, 22, 14];
/** Beside a cue word, which part of the answer it is for. */
const SHORT = {
  problem: "What went wrong",
  did: "What you did",
  result: "The result",
  after: "What you learned",
} as const;

/**
 * Practice in the desktop app, one card at a time: the interviewer asks out loud, the person's turn starts when it
 * stops, with the parts of a good answer on a cue card, then the feedback. The interviewer keeps to the set questions.
 */
export function DeskAsk(p: {
  practice: Practice;
  at: number;
  canSpeak: boolean;
  voice: boolean;
  done: (p: Practice) => void;
  /** Ends the practice; leaves it when nothing was answered yet. */
  end: () => void;
}) {
  const q = p.practice.questions[p.at]!;
  const count = p.practice.questions.length;
  const [hints] = useState(p.practice.hints);
  const speech = useSpeech(hints, p.voice);
  const listenNext = useRef<() => void>(() => undefined);
  const aloud = useAloud(q, p.voice, q.answers.length > 0, () => listenNext.current(), true);
  const router = useRouter();
  const { busy, run } = useJob();
  const [text, setText] = useState<string | null>(p.canSpeak ? null : "");
  const [how, setHow] = useState<"spoken" | "typed">(p.canSpeak ? "spoken" : "typed");
  const [error, setError] = useState("");
  const key = useRef("");
  const seconds = useRef(0);
  useEffect(() => {
    seconds.current = speech.seconds;
  }, [speech.seconds]);
  const on = speech.state === "listening" || speech.state === "paused";
  const loading = speech.state === "loading";
  const covered = coveredIn([...speech.lines, speech.live].filter(Boolean).join(" "));
  const begin = () => {
    aloud.stop();
    setHow("spoken");
    setText(null);
    setError("");
    void speech.start();
  };
  useEffect(() => {
    listenNext.current = () => {
      if (p.canSpeak && speech.state === "off" && text === null) begin();
    };
  });
  const send = (said: string, way: "spoken" | "typed") => {
    key.current ||= crypto.randomUUID();
    const input = {
      key: key.current,
      text: said,
      seconds: way === "spoken" ? seconds.current : 0,
      how: way,
      followUp: false,
    };
    const bad = fieldErrors(AnswerInput, input);
    if (bad) {
      setText(said);
      return setError(bad.text ?? "");
    }
    run(
      () => answerLive(q.id, input, () => undefined),
      (made) => {
        p.done(made);
        router.refresh();
      },
      (r) => {
        setText(said);
        if (r.code === "SIGN_IN") router.push("/sign-in?ended=1");
        else setError(r.fields?.text ?? r.message);
      },
    );
  };
  const typeInstead = () => {
    aloud.stop();
    speech.cancel();
    setHow("typed");
    setText(speech.lines.join(" "));
  };

  if (busy)
    return (
      <section className="deskcard deskpq" aria-label="Reading your answer">
        <div className="body busyline" role="status">
          <Spinner /> Reading your answer
        </div>
      </section>
    );

  if (text !== null)
    return (
      <form
        className="deskcard deskpq"
        aria-label="Your answer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text, how);
        }}
      >
        <div className="body">
          <p className="asked">
            {p.at + 1} of {count}. Asked: {q.text}
          </p>
          <Field
            label={how === "spoken" ? "What Recall heard" : "Your answer"}
            name="answer"
            area
            rows={7}
            max={ANSWER_MAX}
            placeholder="Say what went wrong, what you did yourself, and how it ended"
            hint={how === "spoken" ? "Fix any word it got wrong. Recall did not keep the sound." : undefined}
            value={text}
            onChange={(v) => {
              key.current = "";
              setText(v);
              setError("");
            }}
            error={error}
          />
          <button className="btn primary wide" type="submit">
            Get feedback
          </button>
          {p.canSpeak && (
            <button type="button" className="quiet" onClick={begin}>
              Answer out loud instead
            </button>
          )}
        </div>
      </form>
    );

  if (on || loading) {
    const paused = speech.state === "paused";
    return (
      <section className="deskcard deskpq" aria-label="Your turn">
        <div className="bar">
          <span className={`rec ${speech.state === "listening" ? "" : "off"}`} aria-hidden />
          <b role="status">
            {loading ? "Getting ready to listen" : `${paused ? "Paused" : "Your turn"}, ${clock(speech.seconds)}`}
          </b>
          <span className="grow" />
          <span className="mut">
            {p.at + 1} of {count}
          </span>
        </div>
        <div className="body">
          <p className="asked">Asked: {q.text}</p>
          {q.item ? (
            <p className="lbl">From your story, {q.item.title}</p>
          ) : (
            q.approach.length > 0 && <p className="lbl">Points to cover</p>
          )}
          <ul className="cues" aria-label="Cue card">
            {!q.item && q.approach.length > 0
              ? q.approach.map((a) => (
                  <li key={a}>
                    <span>{a}</span>
                    <span />
                  </li>
                ))
              : PARTS.map((x) => {
                  const cue = q.cues[x];
                  const said = covered.includes(x);
                  return (
                    <li key={x} className={said ? "on" : ""}>
                      <span>{cue ?? PART_LABEL[x]}</span>
                      <span>
                        {cue ? SHORT[x] : said ? "Said" : ""}
                        <span className="sr">{said ? ", said" : ", not yet"}</span>
                      </span>
                    </li>
                  );
                })}
          </ul>
          {speech.problem && (
            <p role="alert" className="turnnote" style={{ marginTop: 12, color: "var(--warn)" }}>
              {speech.problem}
            </p>
          )}
          <button
            type="button"
            className="btn primary wide"
            disabled={loading}
            onClick={async () => send(await speech.stop(), "spoken")}
          >
            Done answering
          </button>
          {speech.problem && (
            <button type="button" className="quiet" onClick={typeInstead}>
              Type instead
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="deskcard deskpq" aria-label="The interviewer asks">
      <div className="body">
        <div className="who">
          <span className="face" aria-hidden>
            AM
          </span>
          <div>
            <b>Interviewer</b>
            <span className="mut small" role="status">
              {aloud.on ? "Speaking. " : ""}Question {p.at + 1} of {count}
            </span>
          </div>
          {aloud.on && (
            <span className="wave" aria-hidden>
              {WAVE.map((h, i) => (
                <i key={i} style={{ height: h, animationDelay: `${(i % 5) * 0.12}s` }} />
              ))}
            </span>
          )}
        </div>
        <p className="lbl">What they&apos;re saying</p>
        <h2 className="wrap">{q.text}</h2>
        <p className="turnnote">
          {p.canSpeak
            ? "Your turn starts when the interviewer stops. Recall listens to you, not to the interviewer."
            : "Type your answer when the interviewer stops."}
        </p>
        {speech.problem && (
          <p role="alert" className="turnnote" style={{ color: "var(--warn)" }}>
            {speech.problem}
          </p>
        )}
        <div className="pair">
          <button type="button" className="btn" onClick={aloud.again}>
            Say it again
          </button>
          <button type="button" className="btn" onClick={p.end}>
            End practice
          </button>
        </div>
        {!aloud.on && (
          <button type="button" className="btn primary wide" onClick={p.canSpeak ? begin : typeInstead}>
            <Mic size={17} aria-hidden /> {p.canSpeak ? "Start answering" : "Type my answer"}
          </button>
        )}
        {p.canSpeak && speech.problem && (
          <button type="button" className="quiet" onClick={typeInstead}>
            Type instead
          </button>
        )}
      </div>
    </section>
  );
}

export function DeskReview(p: {
  practice: Practice;
  at: number;
  feedback: Feedback | null;
  busy: boolean;
  again: () => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const f = p.feedback;
  return (
    <section className="deskcard deskpq" aria-label="Feedback on the answer">
      <div className="body">
        <p className="asked">
          {p.at + 1} of {p.practice.questions.length}
        </p>
        {f ? (
          <>
            <div className="score">
              <b>{f.covered.length} of 4</b>
              <span>parts of a good answer</span>
            </div>
            <div className="points">
              {f.keep && (
                <div className="pkeep">
                  <b>Keep doing</b>
                  {f.keep.title}
                </div>
              )}
              {f.change && (
                <div className="pchange">
                  <b>Change one thing</b>
                  {f.change.title}
                </div>
              )}
              {f.leftOut && f.leftOut.length > 0 && (
                <div className="pleft">
                  <b>You left out</b>
                  {f.leftOut[0]}
                </div>
              )}
            </div>
          </>
        ) : (
          <p className="turnnote">There is no feedback for this answer. Try again to get some.</p>
        )}
        <div className="pair">
          <button type="button" className="btn" disabled={p.busy} onClick={p.again}>
            Try again
          </button>
          <button type="button" className="btn primary" disabled={p.busy} onClick={p.onNext}>
            {p.busy && <Spinner />} {p.isLast ? "Finish" : "Next question"}
          </button>
        </div>
      </div>
    </section>
  );
}

export function DeskSummary({ practice }: { practice: Practice }) {
  const router = useRouter();
  const last = practice.questions.map((q) => q.answers.at(-1)?.feedback).filter((f): f is Feedback => !!f);
  const answered = practice.questions.filter((q) => q.answers.length).length;
  const whole = last.filter((f) => f.covered.length === PARTS.length).length;
  const often = new Map<string, number>();
  for (const f of last) if (f.change) often.set(f.change.title, (often.get(f.change.title) ?? 0) + 1);
  const [next, times] = [...often].sort((a, b) => b[1] - a[1])[0] ?? [];
  return (
    <section className="deskcard deskdone deskpq">
      <h1>Practice finished</h1>
      <p className="lede" style={{ marginBottom: 16 }}>
        You answered {answered} {answered === 1 ? "question" : "questions"}.{" "}
        {answered > 0 && `${whole === 0 ? "None" : whole} covered every part.`}
      </p>
      {next && (
        <div className="stack tight">
          <p className="mut small" style={{ fontWeight: 600 }}>
            Work on next
          </p>
          <p>
            {next.replace(/\.$/, "")}.{times && times > 1 ? ` It came up in ${times} answers.` : ""}
          </p>
        </div>
      )}
      <div className="pair">
        <button type="button" className="btn" onClick={() => router.push("/start")}>
          Back to start
        </button>
        <button type="button" className="btn primary" onClick={() => router.push("/practice")}>
          Practice again
        </button>
      </div>
    </section>
  );
}
