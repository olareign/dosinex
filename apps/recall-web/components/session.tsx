"use client";

import {
  AnswerInput,
  ANSWER_MAX,
  coveredIn,
  type Answer,
  type Feedback,
  type Part,
  PART_LABEL,
  PARTS,
  type Practice,
  type Question,
  timeSpent,
} from "@dosinex/recall";
import {
  Check,
  Circle,
  Keyboard,
  LockKeyhole,
  Mic,
  Pause,
  Play,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { finishPractice, saveAnswer } from "@/lib/actions";
import { useAloud } from "@/lib/aloud";
import { fieldErrors } from "@/lib/fields";
import { answerLive } from "@/lib/live";
import { useSpeech } from "@/lib/speech";
import { clock, highlight } from "@/lib/words";
import { DeskAsk, DeskReview, DeskSummary } from "./desk-practice";
import { useFeedback } from "./feedback";
import { Field, Spinner, useJob } from "./ui";

const last = (q: Question): Answer | undefined => q.answers.at(-1);

export function Session({
  first,
  canSpeak,
  voice,
  makesCues,
  desk = false,
}: {
  first: Practice;
  /** Off: people type their answers. */
  canSpeak: boolean;
  /** Online listening and a natural voice for the questions. */
  voice: boolean;
  makesCues: boolean;
  /** In the desktop app: one card at a time, the interviewer asks out loud and keeps to the set questions. */
  desk?: boolean;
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
  /** The question answered a moment ago: its feedback is what the person is looking at. */
  const [fresh, setFresh] = useState("");
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);
  const q = practice.questions[at];
  const go = (n: number) => {
    setAt(n);
    setFresh("");
    setTrying(false);
    window.scrollTo({ top: 0 });
    top.current?.focus();
  };
  if (!q) return desk ? <DeskSummary practice={practice} /> : <Summary practice={practice} open={go} />;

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
  const answered = (p: Practice) => {
    setPractice(p);
    setAt(p.questions.findIndex((x) => x.id === q.id));
    setTrying(false);
    setFresh(q.id);
  };
  if (desk)
    return answer && !trying ? (
      <DeskReview
        practice={practice}
        at={at}
        feedback={answer.feedback}
        busy={busy}
        again={() => setTrying(true)}
        onNext={next >= 0 ? () => go(next) : finish}
        isLast={next < 0}
      />
    ) : (
      <DeskAsk
        key={`${q.id}:${q.answers.length}`}
        practice={practice}
        at={at}
        canSpeak={canSpeak}
        voice={voice}
        done={answered}
        end={practice.answeredCount ? finish : () => router.push("/start")}
      />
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
          fresh={fresh === q.id}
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
          voice={voice}
          done={answered}
          back={answer ? () => setTrying(false) : undefined}
          skip={next >= 0 ? () => go(next) : undefined}
          finish={practice.answeredCount ? finish : undefined}
        />
      )}
    </div>
  );
}

function Head({ practice, at, children }: { practice: Practice; at: number; children?: React.ReactNode }) {
  const q = practice.questions[at]!;
  return (
    <section className="card">
      <div className="row">
        <p className="mut">
          Question {at + 1} of {practice.questions.length}
          {q.followUp && ". A follow-up"}
        </p>
        {children}
      </div>
      <h1 className="wrap" style={{ fontSize: 25 }}>
        {q.text}
      </h1>
    </section>
  );
}
function ReadAloud({ aloud, natural }: { aloud: ReturnType<typeof useAloud>; natural: boolean }) {
  return (
    <div className="btns" style={{ flexWrap: "nowrap" }}>
      {natural && (
        <button
          type="button"
          className="btn icon"
          aria-pressed={aloud.byItself}
          aria-label="Read each question out by itself"
          title={aloud.byItself ? "Questions are read out" : "Questions are not read out"}
          onClick={() => aloud.keep(!aloud.byItself)}
        >
          {aloud.byItself ? <Volume2 size={19} aria-hidden /> : <VolumeX size={19} aria-hidden />}
        </button>
      )}
      <button
        type="button"
        className="btn icon"
        aria-label={aloud.on ? "Stop reading" : "Hear the question"}
        title={aloud.on ? "Stop reading" : "Hear the question"}
        onClick={aloud.on ? aloud.stop : aloud.play}
      >
        {aloud.on ? (
          <Square size={16} aria-hidden />
        ) : natural ? (
          <Play size={18} aria-hidden />
        ) : (
          <Volume2 size={19} aria-hidden />
        )}
      </button>
    </div>
  );
}

function Ask(p: {
  practice: Practice;
  at: number;
  canSpeak: boolean;
  voice: boolean;
  done: (p: Practice) => void;
  back?: () => void;
  skip?: () => void;
  finish?: () => void;
}) {
  const q = p.practice.questions[p.at]!;
  const [hints] = useState(p.practice.hints);
  const speech = useSpeech(hints, p.voice);
  const aloud = useAloud(q, p.voice, q.answers.length > 0);
  const [soFar, setSoFar] = useState<Partial<Feedback>>({});
  const router = useRouter();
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

  const spoken = [...speech.lines, speech.live].filter(Boolean);
  const covered = coveredIn(text ?? spoken.join(" "));
  const on = speech.state === "listening" || speech.state === "paused";
  const begin = () => {
    aloud.stop();
    setHow("spoken");
    setText(null);
    void speech.start();
  };
  const send = () => {
    key.current ||= crypto.randomUUID();
    const input = {
      key: key.current,
      text: text ?? "",
      seconds: how === "spoken" ? seconds.current : 0,
      how,
      followUp: true,
    };
    const bad = fieldErrors(AnswerInput, input);
    if (bad) return setError(bad.text ?? "");
    setSoFar({});
    run(
      () => answerLive(q.id, input, (part) => setSoFar(part)),
      (made) => {
        p.done(made);
        // Answers do not go through an action, so the pages kept ready are told here that something changed.
        router.refresh();
      },
      (r) => (r.code === "SIGN_IN" ? router.push("/sign-in?ended=1") : setError(r.fields?.text ?? r.message)),
    );
  };
  return (
    <div className="two">
      <div className="stack">
        <Head practice={p.practice} at={p.at}>
          <ReadAloud aloud={aloud} natural={p.voice} />
        </Head>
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
              hint={how === "spoken" ? "Fix any word it got wrong. Recall did not keep the sound." : undefined}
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
        {!on && !busy && speech.state !== "loading" && (p.back || p.skip || p.finish) && (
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
      {busy ? (
        <FeedbackCard f={soFar} follow writing />
      ) : (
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
              {q.say && (
                <div className="better">
                  <p className="mut small">{q.followUp ? "One way to say it" : "From your memory"}</p>
                  <p className="wrap">{q.say}</p>
                </div>
              )}
              <p className="mut">Tell it in your own words, in this order:</p>
              <ol className="bullets">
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
              {q.approach.length > 0 || q.say ? (
                <>
                  {q.say && (
                    <div className="better">
                      <p className="mut small">One way to say it</p>
                      <p className="wrap">{q.say}</p>
                    </div>
                  )}
                  {q.approach.length > 0 && (
                    <>
                      <h3>Points to cover</h3>
                      <ul className="bullets">
                        {q.approach.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              ) : (
                <p className="mut">
                  This follows on from your answer. Add one detail: what you would do, and how you would know it worked.
                </p>
              )}
            </div>
          )}
          <div className="last">
            <h2>Covered so far</h2>
            <Ticks parts={covered} />
          </div>
        </aside>
      )}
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
    <section className="answerpanel" aria-label="Your answer">
      {camera ? (
        <video ref={video} autoPlay muted playsInline />
      ) : (
        <div className="quietface">
          <Mic size={34} aria-hidden />
          <p style={{ fontSize: 18 }} role="status">
            {loading
              ? speech.progress > 0 && speech.progress < 1
                ? `Getting the listener ready, ${Math.round(speech.progress * 100)}%`
                : speech.where === "online"
                  ? speech.open
                    ? "Start talking. Your first words are kept."
                    : "Opening the microphone"
                  : "Getting the listener ready"
              : on
                ? "Take your time. Press the red button when you are done."
                : "Press the microphone and answer out loud."}
          </p>
          {loading && speech.where === "device" && (
            <p>The first time downloads about 170 MB, so use Wi-Fi if you can. After that it is kept on this device.</p>
          )}
          {!on && !loading && (
            <p>
              {speech.where === "online"
                ? "Your voice goes to a speech service that turns it into words. Recall does not keep the sound."
                : "Your voice is turned into words on this device. The sound is never sent or kept."}
            </p>
          )}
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
  fresh: boolean;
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
      {f ? (
        <FeedbackCard f={f} follow={p.fresh} before={before} simple={answer.feedbackBy === "rules"} />
      ) : (
        <aside className="card" aria-label="Feedback">
          <p>There is no feedback for this answer. Try again to get some.</p>
        </aside>
      )}
    </div>
  );
}

/** The feedback, whole or still being written. Each piece takes its place as soon as it is there. */
function FeedbackCard({
  f,
  before,
  simple,
  writing,
  follow,
}: {
  f: Partial<Feedback>;
  /** Parts covered on the try before this one. */
  before?: number | undefined;
  simple?: boolean;
  writing?: boolean;
  /** Bring it into view when it starts below the screen, as it does on a phone. */
  follow?: boolean;
}) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    const top = card.current?.getBoundingClientRect().top ?? 0;
    if (follow && (top < 0 || top > innerHeight * 0.6)) card.current?.scrollIntoView({ block: "start" });
  }, [follow]);
  const soon = (lines: number) =>
    writing && (
      <div className="sk-lines" aria-hidden>
        {Array.from({ length: lines }, (_, i) => (
          <i key={i} className="sk" />
        ))}
      </div>
    );
  const point = (label: string, x: Feedback["keep"] | undefined) =>
    x ? (
      <div className="arrive">
        <p className="mut small">{label}</p>
        <h3>{x.title}</h3>
        {x.detail && <p>{x.detail}</p>}
      </div>
    ) : (
      soon(2)
    );
  return (
    <aside
      ref={card}
      className="card stack wide"
      style={{ scrollMarginTop: 76 }}
      aria-label="Feedback"
      aria-busy={writing}
    >
      {f.headline ? (
        <div className="stack tight arrive" role={writing ? "status" : undefined}>
          <h2 style={{ fontSize: 21 }}>{f.headline}</h2>
          {f.covered && (
            <p className="mut">
              You covered {f.covered.length} of 4
              {before !== undefined && f.covered.length > before ? `, up from ${before}` : ""}.
            </p>
          )}
        </div>
      ) : (
        writing && (
          <div className="stack tight" role="status">
            <h2 style={{ fontSize: 21 }}>Reading your answer</h2>
            {soon(1)}
          </div>
        )
      )}
      {f.covered ? <Ticks parts={f.covered} /> : soon(4)}
      {point("Change one thing", f.change)}
      {f.better ? (
        <div className="better arrive">
          <p className="mut small">A stronger way to say it</p>
          <p className="wrap">{f.better}</p>
        </div>
      ) : (
        f.better === undefined && soon(3)
      )}
      {point("Keep doing", f.keep)}
      {f.leftOut && f.leftOut.length > 0 && (
        <div className="arrive">
          <p className="mut small">Left out, from your memory</p>
          <ul className="bullets">
            {f.leftOut.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
      {simple && <p className="mut small">This feedback comes from simple built-in checks, not from an AI.</p>}
    </aside>
  );
}

function Summary({ practice, open }: { practice: Practice; open: (n: number) => void }) {
  const router = useRouter();
  const saved = practice.questions.filter((q) => q.answers.some((a) => a.saved)).length;
  return (
    <div className="stack wide">
      <section className="hero">
        <div className="stack tight" style={{ gap: 6 }}>
          <h1>Practice finished</h1>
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
