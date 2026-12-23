"use client";

import {
  AnswerInput,
  ANSWER_MAX,
  coveredIn,
  type Answer,
  type Part,
  PART_LABEL,
  PARTS,
  type Practice,
  type Question,
  timeSpent,
} from "@dosinex/recall";
import { Check, Circle, Keyboard, LockKeyhole, Mic, Pause, Play, Square, Video, VideoOff, Volume2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { finishPractice, saveAnswer, sendAnswer } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { useSpeech } from "@/lib/speech";
import { clock, highlight } from "@/lib/words";
import { useFeedback } from "./feedback";
import { Field, Spinner, useJob } from "./ui";

const last = (q: Question): Answer | undefined => q.answers.at(-1);

export function Session({
  first,
  canSpeak,
  makesCues,
}: {
  first: Practice;
  /** Off: people type their answers. */
  canSpeak: boolean;
  makesCues: boolean;
}) {
  const [practice, setPractice] = useState(first);
  const [at, setAt] = useState(() =>
    first.finished
      ? -1
      : Math.max(
          0,
          first.questions.findIndex((q) => !q.answers.length),
        ),
  );
  const [trying, setTrying] = useState(false);
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const top = useRef<HTMLDivElement>(null);
  const q = practice.questions[at];
  const go = (n: number) => {
    setAt(n);
    setTrying(false);
    window.scrollTo({ top: 0 });
    top.current?.focus();
  };
  if (!q) return <Summary practice={practice} open={go} />;

  const answer = last(q);
  const next = practice.questions.findIndex((x, i) => i > at && !x.answers.length);
  const finish = () =>
    run(
      () => finishPractice(practice.id),
      (p) => {
        setPractice(p);
        go(-1);
      },
    );
  return (
    <div className="stack" ref={top} tabIndex={-1} style={{ outline: "none" }}>
      <div className="steps" aria-hidden>
        {practice.questions.map((x, i) => (
          <i key={x.id} className={i === at ? "now" : x.answers.length ? "done" : ""} />
        ))}
      </div>
      {answer && !trying ? (
        <Review
          practice={practice}
          at={at}
          answer={answer}
          busy={busy}
          again={() => setTrying(true)}
          save={() =>
            run(
              () => saveAnswer(answer.id),
              (p) => {
                setPractice(p);
                toast(makesCues ? "Saved. Its cues are ready" : "Saved");
              },
            )
          }
          onNext={next >= 0 ? () => go(next) : finish}
          isLast={next < 0}
        />
      ) : (
        <Ask
          key={`${q.id}:${q.answers.length}`}
          practice={practice}
          at={at}
          canSpeak={canSpeak}
          done={(p) => {
            setPractice(p);
            setAt(p.questions.findIndex((x) => x.id === q.id));
            setTrying(false);
            window.scrollTo({ top: 0 });
          }}
          back={answer ? () => setTrying(false) : undefined}
          skip={next >= 0 ? () => go(next) : undefined}
          finish={practice.answeredCount ? finish : undefined}
        />
      )}
    </div>
  );
}

function say(text: string) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en";
  speechSynthesis.speak(u);
}

function Head({ practice, at }: { practice: Practice; at: number }) {
  const q = practice.questions[at]!;
  return (
    <section className="card">
      <div className="row">
        <p className="mut">
          Question {at + 1} of {practice.questions.length}
          {q.followUp && ". A follow-up"}
        </p>
        <button type="button" className="btn icon" aria-label="Hear the question" onClick={() => say(q.text)}>
          <Volume2 size={19} aria-hidden />
        </button>
      </div>
      <h1 className="wrap" style={{ fontSize: 25 }}>
        {q.text}
      </h1>
    </section>
  );
}

function Ask(p: {
  practice: Practice;
  at: number;
  canSpeak: boolean;
  done: (p: Practice) => void;
  back?: () => void;
  skip?: () => void;
  finish?: () => void;
}) {
  const q = p.practice.questions[p.at]!;
  const [hints] = useState(p.practice.hints);
  const speech = useSpeech(hints);
  const { busy, run } = useJob();
  const [text, setText] = useState<string | null>(p.canSpeak ? null : "");
  const [how, setHow] = useState<"spoken" | "typed">(p.canSpeak ? "spoken" : "typed");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"said" | "notes">("said");
  const key = useRef("");
  const seconds = useRef(0);
  useEffect(() => {
    seconds.current = speech.seconds;
  }, [speech.seconds]);
  // Leaving a question also stops it being read out.
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const spoken = [...speech.lines, speech.live].filter(Boolean);
  const covered = coveredIn(text ?? spoken.join(" "));
  const on = speech.state === "listening" || speech.state === "paused";
  const begin = () => {
    window.speechSynthesis?.cancel();
    setHow("spoken");
    setText(null);
    void speech.start();
  };
  const send = () => {
    key.current ||= crypto.randomUUID();
    const input = { key: key.current, text: text ?? "", seconds: how === "spoken" ? seconds.current : 0, how };
    const bad = fieldErrors(AnswerInput, input);
    if (bad) return setError(bad.text ?? "");
    run(
      () => sendAnswer(q.id, input),
      p.done,
      (r) => setError(r.fields?.text ?? r.message),
    );
  };
  return (
    <div className="two">
      <div className="stack">
        <Head practice={p.practice} at={p.at} />
        {text === null ? (
          <Stage
            speech={speech}
            on={on}
            begin={begin}
            end={async () => setText(await speech.stop())}
            type={() => {
              speech.cancel();
              setHow("typed");
              setText(speech.lines.join(" "));
            }}
          />
        ) : (
          <form
            className="card stack"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <Field
              label={how === "spoken" ? "What Recall heard" : "Your answer"}
              name="answer"
              area
              rows={9}
              max={ANSWER_MAX}
              placeholder="Say what went wrong, what you did yourself, and how it ended"
              hint={how === "spoken" ? "Fix any word it got wrong. Your sound was not kept." : undefined}
              value={text}
              onChange={(v) => {
                key.current = "";
                setText(v);
                setError("");
              }}
              error={error}
            />
            <div className="btns">
              <button className="btn primary" type="submit" disabled={busy}>
                {busy && <Spinner />} {busy ? "Reading your answer" : "Get feedback"}
              </button>
              {p.canSpeak && (
                <button className="btn" type="button" disabled={busy} onClick={begin}>
                  <Mic size={17} aria-hidden /> {how === "spoken" ? "Say it again" : "Speak instead"}
                </button>
              )}
            </div>
          </form>
        )}
        {!on && speech.state !== "loading" && (p.back || p.skip || p.finish) && (
          <div className="btns">
            {p.back && (
              <button className="btn" type="button" onClick={p.back}>
                Back to the feedback
              </button>
            )}
            {p.skip && !p.back && (
              <button className="btn" type="button" onClick={p.skip}>
                Skip this one
              </button>
            )}
            {p.finish && (
              <button className="btn" type="button" onClick={p.finish}>
                Finish here
              </button>
            )}
          </div>
        )}
      </div>
      <aside className="card sideby">
        <div className="seg" role="tablist" aria-label="Beside the question">
          <button type="button" role="tab" aria-selected={tab === "said"} onClick={() => setTab("said")}>
            What was said
          </button>
          <button type="button" role="tab" aria-selected={tab === "notes"} onClick={() => setTab("notes")}>
            My notes
          </button>
        </div>
        {tab === "said" ? (
          <div className="talk" role="log" aria-label="What was said">
            <p className="mut small">Interviewer</p>
            <p className="said">{q.text}</p>
            {spoken.length > 0 && (
              <>
                <p className="mut small">You</p>
                <p className="said me wrap">{spoken.join(" ")}</p>
              </>
            )}
          </div>
        ) : q.item ? (
          <div className="stack tight">
            <h3>{q.item.title}</h3>
            <p className="mut">This question is about something you kept. Tell it in your own words, in this order:</p>
            <ol className="stack tight" style={{ gap: 4 }}>
              {PARTS.map((x) => (
                <li key={x}>{PART_LABEL[x]}</li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="stack tight">
            <span className="chip warnc" style={{ justifySelf: "start" }}>
              Not in your memory or CV
            </span>
            <p className="mut">Say honestly that you have not done it, then how you would go about it.</p>
            <ul className="stack tight">
              {q.approach.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="last">
          <h2>Covered so far</h2>
          <Ticks parts={covered} />
        </div>
      </aside>
    </div>
  );
}

const Ticks = ({ parts }: { parts: Part[] }) => (
  <ul className="ticks" style={{ marginTop: 8 }}>
    {PARTS.map((x) => (
      <li key={x} className={parts.includes(x) ? "on" : ""}>
        {parts.includes(x) ? (
          <Check size={18} aria-hidden />
        ) : (
          <Circle size={15} aria-hidden style={{ margin: "0 1.5px" }} />
        )}
        {PART_LABEL[x]}
        <span className="sr">{parts.includes(x) ? "covered" : "not yet"}</span>
      </li>
    ))}
  </ul>
);

function Stage({
  speech,
  on,
  begin,
  end,
  type,
}: {
  speech: ReturnType<typeof useSpeech>;
  on: boolean;
  begin: () => void;
  end: () => void;
  type: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<MediaStream | null>(null);
  const { toast } = useFeedback();
  useEffect(() => {
    if (video.current) video.current.srcObject = camera;
    return () => camera?.getTracks().forEach((t) => t.stop());
  }, [camera]);
  const loading = speech.state === "loading";
  const paused = speech.state === "paused";
  return (
    <section className="stage" aria-label="Your answer">
      {camera ? (
        <video ref={video} autoPlay muted playsInline />
      ) : (
        <div className="quietface">
          <Mic size={34} aria-hidden />
          <p style={{ fontSize: 18 }} role="status">
            {loading
              ? speech.progress > 0 && speech.progress < 1
                ? `Getting the listener ready, ${Math.round(speech.progress * 100)}%`
                : "Getting the listener ready"
              : on
                ? "Take your time. Press the red button when you are done."
                : "Press the microphone and answer out loud."}
          </p>
          {loading && (
            <p>The first time downloads about 170 MB, so use Wi-Fi if you can. After that it is kept on this device.</p>
          )}
          {!on && !loading && <p>Your voice is turned into words on this device. The sound is never sent or kept.</p>}
          {speech.problem && (
            <p role="alert" style={{ color: "#ffd9a8" }}>
              {speech.problem}
            </p>
          )}
        </div>
      )}
      {(on || loading) && (
        <span className="tag l">
          <span className={`dot ${speech.state === "listening" ? "on" : ""}`} aria-hidden />
          {loading ? "Starting" : `${paused ? "Paused" : "Listening"}, ${clock(speech.seconds)}`}
        </span>
      )}
      {camera && (
        <span className="tag r">
          <LockKeyhole size={14} aria-hidden /> Only you see this. Video is not saved.
        </span>
      )}
      <div className="dock">
        {on ? (
          <button type="button" aria-label={paused ? "Carry on" : "Pause"} onClick={() => speech.pause(!paused)}>
            {paused ? <Play size={20} aria-hidden /> : <Pause size={20} aria-hidden />}
          </button>
        ) : (
          <button type="button" aria-label="Type instead" title="Type instead" onClick={type}>
            <Keyboard size={20} aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label={camera ? "Turn the camera off" : "Turn the camera on"}
          onClick={async () => {
            if (camera) return setCamera(null);
            try {
              setCamera(await navigator.mediaDevices.getUserMedia({ video: true }));
            } catch {
              toast("The camera could not be opened. You can practise without it.", true);
            }
          }}
        >
          {camera ? <VideoOff size={20} aria-hidden /> : <Video size={20} aria-hidden />}
        </button>
        {on ? (
          <button type="button" className="stop" aria-label="Stop and see my words" onClick={end}>
            <Square size={19} aria-hidden />
          </button>
        ) : (
          <button type="button" className="go" aria-label="Start answering" disabled={loading} onClick={begin}>
            {loading ? <Spinner /> : <Mic size={20} aria-hidden />}
          </button>
        )}
      </div>
    </section>
  );
}

const STRETCH = { scene: "Setting the scene", did: "What you did", result: "The result" } as const;
function Review(p: {
  practice: Practice;
  at: number;
  answer: Answer;
  busy: boolean;
  again: () => void;
  save: () => void;
  onNext: () => void;
  isLast: boolean;
}) {
  const { answer } = p;
  const f = answer.feedback;
  const before = p.practice.questions[p.at]!.answers.at(-2)?.feedback?.covered.length;
  const time = answer.how === "spoken" ? timeSpent(answer.text, answer.seconds) : [];
  return (
    <div className="two">
      <div className="stack" style={{ gridTemplateRows: "auto 1fr" }}>
        <Head practice={p.practice} at={p.at} />
        <section className="card stack" style={{ gridTemplateRows: "auto auto 1fr" }} aria-labelledby="yousaid">
          <div className="row">
            <h2 id="yousaid">What you said</h2>
            <span className="mut small">
              {answer.attempt > 1 && `Try ${answer.attempt}`}
              {answer.how === "spoken" &&
                answer.seconds > 0 &&
                `${answer.attempt > 1 ? ", " : ""}${clock(answer.seconds)}`}
            </span>
          </div>
          <p className="answer wrap">
            {highlight(answer.text, f?.strongest ?? []).map((s, i) =>
              s.strong ? <mark key={i}>{s.text}</mark> : s.text,
            )}
          </p>
          <div className="stack" style={{ alignContent: "end" }}>
            {time.length > 1 && (
              <div className="stack tight">
                <h3>Where the time went</h3>
                <div className="time">
                  {time.map((t) => (
                    <div key={t.part} className={t.part} style={{ flex: t.seconds }}>
                      <i aria-hidden />
                      <span className="mut small">
                        {STRETCH[t.part]}, {t.seconds}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="btns">
              <button type="button" className="btn primary" disabled={p.busy} onClick={p.onNext}>
                {p.busy && <Spinner />} {p.isLast ? "Finish" : "Next question"}
              </button>
              {answer.saved ? (
                <Link className="btn" href="/cues">
                  <Check size={17} className="ok" aria-hidden /> Saved. Open cues
                </Link>
              ) : (
                <button type="button" className="btn soft" disabled={p.busy} onClick={p.save}>
                  Save answer
                </button>
              )}
              <button type="button" className="btn" disabled={p.busy} onClick={p.again}>
                Try again
              </button>
            </div>
          </div>
        </section>
      </div>
      <aside className="card stack wide" aria-label="Feedback">
        {f ? (
          <>
            <div className="stack tight">
              <h2 style={{ fontSize: 21 }}>{f.headline}</h2>
              <p className="mut">
                You covered {f.covered.length} of 4
                {before !== undefined && f.covered.length > before ? `, up from ${before}` : ""}.
              </p>
            </div>
            <Ticks parts={f.covered} />
            {[
              ["Change one thing", f.change],
              ["Keep doing", f.keep],
            ].map(([label, x]) => {
              const point = x as typeof f.keep;
              return (
                <div key={label as string}>
                  <p className="mut small">{label as string}</p>
                  <h3>{point.title}</h3>
                  {point.detail && <p>{point.detail}</p>}
                </div>
              );
            })}
            {f.leftOut.length > 0 && (
              <div>
                <p className="mut small">Left out, from your memory</p>
                <ul className="stack tight" style={{ gap: 5 }}>
                  {f.leftOut.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
            {answer.feedbackBy === "rules" && (
              <p className="mut small">This feedback comes from simple built-in checks, not from an AI.</p>
            )}
          </>
        ) : (
          <p>There is no feedback for this answer. Try again to get some.</p>
        )}
      </aside>
    </div>
  );
}

function Summary({ practice, open }: { practice: Practice; open: (n: number) => void }) {
  const router = useRouter();
  const saved = practice.questions.filter((q) => q.answers.some((a) => a.saved)).length;
  return (
    <div className="stack wide">
      <section className="hero">
        <div className="stack tight" style={{ gap: 6 }}>
          <h1>That is one more practice done</h1>
          <p>
            {practice.jobTitle}
            {practice.company && `, ${practice.company}`}. {practice.answeredCount} of {practice.questions.length}{" "}
            answered, {saved} saved.
          </p>
        </div>
        <button type="button" className="btn primary" onClick={() => router.push("/practice")}>
          <Mic size={18} aria-hidden /> Start another
        </button>
      </section>
      <section className="card" aria-labelledby="answers">
        <h2 id="answers" style={{ marginBottom: 14 }}>
          Your answers
        </h2>
        <ul className="rows">
          {practice.questions.map((q, i) => {
            const a = last(q);
            return (
              <li key={q.id} className="row">
                <div>
                  <h3 className="wrap">{q.text}</h3>
                  <p className="mut small">
                    {a ? `Covered ${a.feedback?.covered.length ?? 0} of 4${a.saved ? ". Saved" : ""}` : "Not answered"}
                  </p>
                </div>
                <button type="button" className="btn" onClick={() => open(i)}>
                  {a ? "Open" : "Answer it"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
