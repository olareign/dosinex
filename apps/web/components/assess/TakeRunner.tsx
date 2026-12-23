"use client";

import { AlertTriangle, BatteryMedium, Check, LayoutGrid, Maximize, ShieldCheck, Wifi, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { logEventAction, saveAnswerAction, submitAction } from "@/app/(assess)/assess/actions";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";
import { QuestionMap } from "@/components/assess/QuestionMap";
import { FileUpload } from "@/components/hiring/FileUpload";
import {
  ALERT_AT,
  EVENT_TEXT,
  isAnswered,
  wordCount,
  type AnswerValue,
  type EventKind,
  type Item,
} from "@/content/assessments";
import { numberList } from "@/content/question-map";
import { TASK_KINDS } from "@/content/assessments";
import { CodeTask } from "@/components/tasks/CodeTask";
import { DesignStudio } from "@/components/tasks/DesignStudio";
import { FrontendTask } from "@/components/tasks/FrontendTask";
import { PinBoard } from "@/components/tasks/PinBoard";
import { Recorder } from "@/components/tasks/Recorder";
import { StrictChecks } from "@/components/tasks/StrictChecks";
import { SystemDesigner } from "@/components/tasks/SystemDesigner";
import type { PublicTask } from "@/components/tasks/public-config";

/*
 * The test itself. The server holds the deadline; this screen only counts down to it. Answers save a moment after
 * typing stops; if the connection drops they wait on this device and save when it returns. Leaving the window,
 * leaving full screen and paste attempts are recorded and shown to the person straight away, with exactly what
 * happened. Nothing here can fail them: the recruiter sees the record and decides.
 */

type PublicItem = Pick<Item, "id" | "kind" | "prompt" | "options" | "points" | "section">;
type Files = Record<string, { id: string; name: string; size: number }[]>;

type Props = {
  inviteId: string;
  title: string;
  company: string;
  items: PublicItem[];
  saved: Record<string, AnswerValue>;
  files: Files;
  attachments: Files;
  deadline: string;
  serverNow: string;
  onePerScreen: boolean;
  foulSoFar: number;
  /** Settings the browser may see for task questions (no hidden tests, no marking). */
  tasks: Record<string, PublicTask>;
  strict: { camera: boolean; screen: boolean };
};

type Battery = { level: number; charging: boolean } | null;
type Net = { online: boolean; weak: boolean; label: string };
type Foul = { kind: EventKind; at: Date; question: number; count: number; seconds?: number } | null;

const QUEUE = (id: string) => `dosinex:assess:${id}`;
const FLAGS = (id: string) => `dosinex:assess-flags:${id}`;
const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

function readNet(): Net {
  const c = (navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number } }).connection;
  if (!navigator.onLine) return { online: false, weak: true, label: "Offline" };
  const weak = Boolean(
    c && (c.effectiveType === "slow-2g" || c.effectiveType === "2g" || (c.downlink !== undefined && c.downlink < 0.4)),
  );
  return { online: true, weak, label: weak ? "Weak" : "Good" };
}

export function TakeRunner(p: Props) {
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(p.saved);
  // Flags are a note to self, kept on this device so a refresh or a dropped connection does not lose them. They are
  // read after the first paint, so the server and the browser draw the same thing at first.
  const [flags, setFlags] = useState<Set<string>>(new Set());
  const flagsLoaded = useRef(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FLAGS(p.inviteId));
      const ids: unknown = raw ? JSON.parse(raw) : [];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of device storage after mount
      if (Array.isArray(ids)) setFlags(new Set(ids.filter((x): x is string => typeof x === "string")));
    } catch {
      // Unreadable storage: start with no flags.
    }
    flagsLoaded.current = true;
  }, [p.inviteId]);
  useEffect(() => {
    if (!flagsLoaded.current) return;
    try {
      window.localStorage.setItem(FLAGS(p.inviteId), JSON.stringify([...flags]));
    } catch {
      // Private mode or storage full: flags still work for this visit.
    }
  }, [flags, p.inviteId]);
  const [save, setSave] = useState<"saved" | "saving" | "queued" | "error">("saved");
  const [left, setLeft] = useState(() => new Date(p.deadline).getTime() - new Date(p.serverNow).getTime());
  const [net, setNet] = useState<Net>({ online: true, weak: false, label: "Good" });
  const [battery, setBattery] = useState<Battery>(null);
  const [fullscreen, setFullscreen] = useState(true);
  const [foulCount, setFoulCount] = useState(p.foulSoFar);
  const [foul, setFoul] = useState<Foul>(null);
  const [asking, setAsking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const blurAt = useRef<Date | null>(null);
  const atRef = useRef(at);
  // The browser clock may be wrong: count down from the server's own time, corrected for the difference.
  const skew = useRef(0);
  useEffect(() => {
    atRef.current = at;
  }, [at]);
  useEffect(() => {
    skew.current = new Date(p.serverNow).getTime() - Date.now();
  }, [p.serverNow]);

  const item = p.items[at]!;
  const answered = p.items.filter((i) => isAnswered(answers[i.id])).length;

  // ── Saving, with a queue that survives a dropped connection ──
  const flush = useCallback(async () => {
    let queue: Record<string, AnswerValue> = {};
    try {
      queue = JSON.parse(localStorage.getItem(QUEUE(p.inviteId)) ?? "{}") as Record<string, AnswerValue>;
    } catch {
      queue = {};
    }
    const ids = Object.keys(queue);
    if (ids.length === 0) return;
    setSave("saving");
    for (const id of ids) {
      try {
        const r = await saveAnswerAction(p.inviteId, id, queue[id]);
        if (!r.ok) {
          setSave("error");
          return;
        }
        delete queue[id];
        try {
          localStorage.setItem(QUEUE(p.inviteId), JSON.stringify(queue));
        } catch {
          /* storage full or blocked: the answer is saved on the server already */
        }
      } catch {
        setSave("queued");
        return;
      }
    }
    setSave("saved");
  }, [p.inviteId]);

  const setAnswer = (itemId: string, v: AnswerValue) => {
    setAnswers((a) => ({ ...a, [itemId]: v }));
    try {
      const q = JSON.parse(localStorage.getItem(QUEUE(p.inviteId)) ?? "{}") as Record<string, AnswerValue>;
      q[itemId] = v;
      localStorage.setItem(QUEUE(p.inviteId), JSON.stringify(q));
    } catch {
      /* private mode: we still save straight to the server below */
    }
    clearTimeout(timers.current[itemId]);
    timers.current[itemId] = setTimeout(() => {
      if (navigator.onLine) void flush();
      else setSave("queued");
    }, 700);
  };

  // ── Recording events and telling the person what happened ──
  const record = useCallback(
    async (kind: EventKind, detail = "", seconds?: number) => {
      const out = await logEventAction(p.inviteId, kind, detail).catch(() => null);
      const count = out?.count ?? foulCount + 1;
      setFoulCount(count);
      if (kind !== "offline") setFoul({ kind, at: new Date(), question: atRef.current + 1, count, seconds });
    },
    [p.inviteId, foulCount],
  );

  useEffect(() => {
    if (foul && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [foul]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") blurAt.current = new Date();
      else if (blurAt.current) {
        const secs = Math.round((Date.now() - blurAt.current.getTime()) / 1000);
        blurAt.current = null;
        if (secs >= 1) void record("blur", `${secs} ${secs === 1 ? "second" : "seconds"}`, secs);
      }
    };
    const onBlur = () => {
      if (!blurAt.current) blurAt.current = new Date();
    };
    const onFocus = () => {
      if (blurAt.current && document.visibilityState === "visible") {
        const secs = Math.round((Date.now() - blurAt.current.getTime()) / 1000);
        blurAt.current = null;
        // A focus change shorter than a second is usually the browser itself (a permission prompt, a dialog).
        if (secs >= 1) void record("blur", `${secs} ${secs === 1 ? "second" : "seconds"}`, secs);
      }
    };
    const onFs = () => {
      const on = Boolean(document.fullscreenElement);
      setFullscreen(on);
      if (!on) void record("fullscreen_exit");
    };
    const onOnline = () => {
      setNet(readNet());
      void flush();
    };
    const onOffline = () => {
      setNet(readNet());
      void logEventAction(p.inviteId, "offline", "").catch(() => null);
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    // First readings after the screen is up (not during the effect itself, which would render twice).
    const first = setTimeout(() => {
      setFullscreen(Boolean(document.fullscreenElement) || !document.fullscreenEnabled);
      setNet(readNet());
      void flush();
    }, 0);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearTimeout(first);
    };
  }, [record, flush, p.inviteId]);

  // Battery, where the browser shares it (Chromium); elsewhere we simply do not show a level.
  useEffect(() => {
    let alive = true;
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener: (e: string, f: () => void) => void;
      }>;
    };
    void nav.getBattery?.().then((b) => {
      const read = () => alive && setBattery({ level: b.level, charging: b.charging });
      read();
      b.addEventListener("levelchange", read);
      b.addEventListener("chargingchange", read);
    });
    const tick = setInterval(() => setNet(readNet()), 5000);
    return () => {
      alive = false;
      clearInterval(tick);
    };
  }, []);

  // ── The timer; at zero the answers are submitted ──
  // ── Ending: by the person (Submit) or by the clock. Says what is happening at every step, and always ends on the
  // receipt: the server locks the attempt at the deadline whatever happens here.
  type Ending = { by: "you" | "time"; state: "saving" | "done" | "error"; error?: string };
  const [ending, setEnding] = useState<Ending | null>(null);
  const endingRef = useRef(false);
  const receipt = `/dashboard/assessments/${p.inviteId}`;
  const finish = useCallback(
    async (by: "you" | "time") => {
      if (endingRef.current) return;
      endingRef.current = true;
      setSubmitting(true);
      setEnding({ by, state: "saving" });
      await flush().catch(() => undefined);
      // A dropped connection gets three tries, a little further apart each time.
      let r: Awaited<ReturnType<typeof submitAction>> | null = null;
      for (let i = 0; i < 3 && !r; i++) {
        r = await submitAction(p.inviteId).catch(() => null);
        if (!r) await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
      }
      try {
        localStorage.removeItem(QUEUE(p.inviteId));
      } catch {
        /* nothing to clear */
      }
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      if (r?.ok) {
        setEnding({ by, state: "done" });
        router.replace(receipt);
        // If the move to the receipt stalls (a slow network), go there the plain way: a full load cannot get stuck the
        // way a client transition can, which is the point of this fallback.
        setTimeout(() => {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          if (window.location.pathname.startsWith("/assess/")) window.location.assign(receipt);
        }, 5000);
        return;
      }
      setSubmitting(false);
      endingRef.current = by === "time";
      setEnding({
        by,
        state: "error",
        error:
          r?.error ??
          (by === "time"
            ? "We could not reach Dosinex. Nothing is lost: every answer that saved counts, and the assessment was submitted when the time ran out."
            : "We could not reach Dosinex, so your answers are not submitted yet. They are saved; try again when you are back online."),
      });
    },
    [flush, p.inviteId, receipt, router],
  );

  useEffect(() => {
    const t = setInterval(() => {
      const ms = new Date(p.deadline).getTime() - (Date.now() + skew.current);
      setLeft(ms);
      if (ms <= 0) {
        clearInterval(t);
        void finish("time");
      }
    }, 1000);
    return () => clearInterval(t);
  }, [p.deadline, finish]);

  const blockPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    void record("paste", `question ${at + 1}`);
  };

  const weakNet = !net.online || net.weak;
  const lowBattery = battery !== null && battery.level < 0.15 && !battery.charging;
  const textOf = (id: string) => {
    const v = answers[id];
    return v && "text" in v ? v.text : "";
  };
  function typeText(itemId: string, v: string) {
    if (v.length - textOf(itemId).length > 200) void record("large_input", `question ${atRef.current + 1}`);
    setAnswer(itemId, { text: v });
  }
  const choiceOf = (id: string) => {
    const v = answers[id];
    return v && "choice" in v ? v.choice : [];
  };

  const status = (
    <>
      <span className={`ax-pill${!net.online ? " ax-pill--b" : net.weak ? " ax-pill--w" : ""}`}>
        <Wifi size={13} aria-hidden="true" /> {net.label}
      </span>
      {battery && (
        <span className={`ax-pill${lowBattery ? " ax-pill--b" : ""}`}>
          <BatteryMedium size={13} aria-hidden="true" /> {Math.round(battery.level * 100)}%
        </span>
      )}
      <span className={`ax-pill${foulCount ? " ax-pill--w" : ""}`}>
        {foulCount ? `${foulCount} recorded` : "No issues"}
      </span>
    </>
  );

  const blocked = (k: number) => () => void record("paste", `question ${k + 1}`);
  /** The task kinds (Phase B and C): each has its own editor. */
  const renderTask = (item: PublicItem) => {
    const t = p.tasks[item.id];
    const v = answers[item.id];
    const k = p.items.findIndex((x) => x.id === item.id);
    if (!t) return null;
    switch (t.kind) {
      case "code":
        return (
          <CodeTask
            inviteId={p.inviteId}
            itemId={item.id}
            task={t}
            value={v && "code" in v ? v : null}
            onChange={(a) => setAnswer(item.id, a)}
            onPasteBlocked={blocked(k)}
          />
        );
      case "frontend":
        return (
          <FrontendTask
            task={t}
            value={v && "files" in v ? v : null}
            onChange={(a) => setAnswer(item.id, a)}
            onPasteBlocked={blocked(k)}
          />
        );
      case "design":
        if (t.mode === "critique") {
          const pins = v && "pins" in v ? v.pins : [];
          return t.image ? (
            <PinBoard
              label="The screen to critique. Tap a spot to pin a note."
              pins={pins}
              onAdd={(x, y, note) => setAnswer(item.id, { pins: [...pins, { x, y, note }].slice(0, 30) })}
              onEdit={(i, note) => setAnswer(item.id, { pins: pins.map((q, j) => (j === i ? { ...q, note } : q)) })}
              onRemove={(i) => setAnswer(item.id, { pins: pins.filter((_, j) => j !== i) })}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a private file served by our own checked route */}
              <img src={`/api/assess/file/${t.image.id}`} alt={t.image.name} draggable={false} />
            </PinBoard>
          ) : (
            <p className="tk-err">
              The screen for this question is missing. Tell the recruiter in a note after you submit.
            </p>
          );
        }
        return (
          <DesignStudio
            config={t}
            value={v && "scene" in v ? v.scene : null}
            onChange={(scene) => setAnswer(item.id, { scene })}
          />
        );
      case "system":
        return (
          <SystemDesigner
            parts={t.parts}
            rules={t.rules}
            value={v && "map" in v ? v.map : null}
            onChange={(map) => setAnswer(item.id, { map })}
          />
        );
      case "recording":
        return (
          <Recorder
            inviteId={p.inviteId}
            itemId={item.id}
            task={t}
            value={v && "mediaId" in v ? v : null}
            onChange={(a) => {
              // Saved at once: a recording is not something to lose to a dropped tab.
              setAnswer(item.id, a);
            }}
          />
        );
    }
  };

  /* The handlers below run on events, never during render; the rule cannot see that through a helper. */
  /* eslint-disable react-hooks/refs */
  /** One question with its answer control. In "all on one page" mode every question is drawn, one under another. */
  const renderQuestion = (item: PublicItem, k: number) => (
    <section key={item.id} id={`qs-${item.id}`} className="ax-qs">
      <span className="ax-qn">
        Question {k + 1} of {p.items.length} · {item.points} {item.points === 1 ? "point" : "points"}
        {item.section ? ` · ${item.section}` : ""}
      </span>
      <h1 id={`q-${item.id}`}>{item.prompt}</h1>

      {(p.attachments[item.id] ?? []).map((f) => (
        <a
          key={f.id}
          href={`/api/assess/file/${f.id}`}
          className="hr-choice"
          style={{ textDecoration: "none", color: "inherit" }}
          target="_blank"
          rel="noopener"
        >
          <b style={{ flex: 1 }}>{f.name}</b>
          <span className="hr-fine">Open</span>
        </a>
      ))}

      {(item.kind === "single" || item.kind === "multi") && (
        <div
          role={item.kind === "single" ? "radiogroup" : "group"}
          aria-labelledby={`q-${item.id}`}
          style={{ display: "grid", gap: 10 }}
        >
          {item.options.map((o, i) => {
            const on = choiceOf(item.id).includes(i);
            return (
              <label key={i} className="ax-opt" aria-checked={on}>
                <input
                  type={item.kind === "single" ? "radio" : "checkbox"}
                  name={`a-${item.id}`}
                  checked={on}
                  onChange={() =>
                    setAnswer(item.id, {
                      choice:
                        item.kind === "single"
                          ? [i]
                          : on
                            ? choiceOf(item.id).filter((x) => x !== i)
                            : [...choiceOf(item.id), i],
                    })
                  }
                />
                {o}
              </label>
            );
          })}
        </div>
      )}
      {item.kind === "truefalse" && (
        <div role="radiogroup" aria-labelledby={`q-${item.id}`} style={{ display: "grid", gap: 10 }}>
          {[true, false].map((t) => {
            const v = answers[item.id];
            const on = Boolean(v && "truth" in v && v.truth === t);
            return (
              <label key={String(t)} className="ax-opt" aria-checked={on}>
                <input
                  type="radio"
                  name={`a-${item.id}`}
                  checked={on}
                  onChange={() => setAnswer(item.id, { truth: t })}
                />
                {t ? "True" : "False"}
              </label>
            );
          })}
        </div>
      )}
      {item.kind === "number" && (
        <input
          className="sp-input"
          type="number"
          inputMode="decimal"
          step="any"
          aria-labelledby={`q-${item.id}`}
          style={{ maxWidth: 240, fontSize: 16 }}
          value={(() => {
            const v = answers[item.id];
            return v && "number" in v && v.number !== null ? v.number : "";
          })()}
          onPaste={blockPaste}
          onChange={(e) => setAnswer(item.id, { number: e.target.value === "" ? null : Number(e.target.value) })}
          placeholder="Your answer"
        />
      )}
      {(item.kind === "gap" || item.kind === "short") && (
        <input
          className="sp-input"
          aria-labelledby={`q-${item.id}`}
          style={{ fontSize: 16 }}
          value={textOf(item.id)}
          maxLength={2000}
          onPaste={blockPaste}
          onChange={(e) => typeText(item.id, e.target.value)}
          placeholder="Your answer"
        />
      )}
      {(item.kind === "long" || item.kind === "review") && (
        <>
          <textarea
            className="ax-ta"
            aria-labelledby={`q-${item.id}`}
            value={textOf(item.id)}
            maxLength={20000}
            onPaste={blockPaste}
            onDrop={(e) => e.preventDefault()}
            onChange={(e) => typeText(item.id, e.target.value)}
            placeholder="Type your answer here"
          />
          <span className="ax-note">Paste is turned off for this assessment · {wordCount(textOf(item.id))} words</span>
        </>
      )}
      {renderTask(item)}
      {item.kind === "file" && (
        <FileUpload
          itemId={item.id}
          inviteId={p.inviteId}
          label="Upload your file"
          files={p.files[item.id] ?? []}
          onUploaded={(f) => setAnswers((a) => ({ ...a, [item.id]: { fileId: f.id } }))}
        />
      )}
    </section>
  );

  /* eslint-enable react-hooks/refs */

  const mapQuestions = p.items.map((it) => ({
    id: it.id,
    section: it.section ?? "",
    answered: isAnswered(answers[it.id]),
    flagged: flags.has(it.id),
  }));
  const unanswered = mapQuestions.flatMap((q, k) => (q.answered ? [] : [k]));
  const flaggedAt = mapQuestions.flatMap((q, k) => (q.flagged ? [k] : []));
  /** Goes to a question from the map: one-per-screen shows it, all-on-one-page scrolls to it. */
  const pick = (k: number) => {
    setAt(k);
    sheet.current?.close();
    if (!p.onePerScreen)
      document.getElementById(`qs-${p.items[k].id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const exam = (
    <div className="ax">
      <header className="ax-bar">
        <LogoMark size={26} alt="Dosinex" />
        <b>{p.title}</b>
        <span className="hr-muted ax-hide-sm">· {p.company}</span>
        <span className="ax-bar-spacer" />
        <span className={`ax-saved${save === "saved" ? "" : " ax-saved--warn"}`} role="status">
          <Check size={14} aria-hidden="true" />
          {save === "saved"
            ? "Saved"
            : save === "saving"
              ? "Saving…"
              : save === "queued"
                ? "Saved on this device"
                : "Not saved, check your connection"}
        </span>
        <span className={`ax-timer${left < 5 * 60_000 ? " ax-timer--low" : ""}`} role="timer" aria-label="Time left">
          {fmt(left)} left
        </span>
        <button
          type="button"
          className="sp-btn sp-btn--ghost ax-hide-sm"
          onClick={() => setAsking(true)}
          disabled={submitting}
        >
          Submit
        </button>
      </header>
      <div
        className="ax-progress"
        role="progressbar"
        aria-label="Questions answered"
        aria-valuemin={0}
        aria-valuemax={p.items.length}
        aria-valuenow={answered}
      >
        <i style={{ width: `${p.items.length ? (answered / p.items.length) * 100 : 0}%` }} />
      </div>
      <div className="ax-mstat" role="status">
        {status}
        <button
          type="button"
          className="ax-mapbtn"
          onClick={() => sheet.current?.showModal()}
          aria-haspopup="dialog"
          aria-label={`Questions, ${answered} of ${p.items.length} answered`}
        >
          <LayoutGrid size={15} aria-hidden="true" /> {answered}/{p.items.length}
        </button>
      </div>
      <div className={`ax-exam${p.onePerScreen && TASK_KINDS.includes(item.kind) ? " ax-exam--wide" : ""}`}>
        <nav className="ax-nav" aria-label="Questions">
          <QuestionMap questions={mapQuestions} at={at} onPick={pick} />
        </nav>

        <main className="ax-q">
          {!fullscreen && (
            <div className="ax-banner ax-banner--w" role="alert">
              <span>
                <b>You left full screen.</b> This was recorded for {p.company}. Return to full screen to continue.
              </span>
              <button
                type="button"
                className="sp-btn sp-btn--ghost"
                style={{ marginLeft: "auto" }}
                onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}
              >
                <Maximize size={15} aria-hidden="true" /> Return to full screen
              </button>
            </div>
          )}
          {weakNet && (
            <div className="ax-banner ax-banner--w" role="status">
              <span>
                <b>{net.online ? "Your connection is weak." : "You are offline."}</b> Keep going: answers are kept on
                this device and save when the signal returns. The timer keeps running.
              </span>
            </div>
          )}
          {lowBattery && (
            <div className="ax-banner ax-banner--b" role="alert">
              <span>
                <b>Battery at {Math.round((battery?.level ?? 0) * 100)}%.</b> Plug in your charger now. If your device
                switches off, your saved answers are kept, but the timer keeps running.
              </span>
            </div>
          )}

          {p.onePerScreen ? renderQuestion(item, at) : p.items.map((it, k) => renderQuestion(it, k))}

          <div className="ax-foot">
            {p.onePerScreen ? (
              <>
                <button
                  type="button"
                  className="sp-btn sp-btn--ghost"
                  onClick={() => setAt((x) => Math.max(0, x - 1))}
                  disabled={at === 0}
                >
                  ← Previous
                </button>
                <button
                  type="button"
                  className="sp-btn sp-btn--ghost"
                  aria-pressed={flags.has(item.id)}
                  onClick={() =>
                    setFlags((f) =>
                      f.has(item.id) ? new Set([...f].filter((x) => x !== item.id)) : new Set([...f, item.id]),
                    )
                  }
                >
                  {flags.has(item.id) ? "Unflag" : "Flag for later"}
                </button>
                <span style={{ flex: 1 }} className="ax-hide-sm" />
                {at < p.items.length - 1 ? (
                  <button type="button" className="sp-btn sp-btn--primary ax-next" onClick={() => setAt((x) => x + 1)}>
                    Next question →
                  </button>
                ) : (
                  <button
                    type="button"
                    className="sp-btn sp-btn--primary ax-next"
                    onClick={() => setAsking(true)}
                    disabled={submitting}
                  >
                    {submitting ? "Submitting…" : "Review and submit"}
                  </button>
                )}
              </>
            ) : (
              <>
                <span style={{ flex: 1 }} className="ax-hide-sm" />
                <button
                  type="button"
                  className="sp-btn sp-btn--primary ax-next"
                  onClick={() => setAsking(true)}
                  disabled={submitting}
                >
                  {submitting ? "Submitting…" : "Review and submit"}
                </button>
              </>
            )}
          </div>
        </main>

        <aside className="ax-rail" aria-label="Live checks">
          <h2>Live checks</h2>
          <div className={`ax-stt${!net.online ? " ax-stt--b" : net.weak ? " ax-stt--w" : ""}`}>
            <span className="ax-ic">
              <Wifi size={17} aria-hidden="true" />
            </span>
            <span>
              <b>Connection: {net.label}</b>
              <small>
                {net.online && !net.weak ? "Answers saving normally" : "Saving on this device until it improves"}
              </small>
            </span>
          </div>
          <div className={`ax-stt${lowBattery ? " ax-stt--b" : ""}`}>
            <span className="ax-ic">
              <BatteryMedium size={17} aria-hidden="true" />
            </span>
            <span>
              <b>Battery: {battery ? `${Math.round(battery.level * 100)}%` : "not shared"}</b>
              <small>
                {battery
                  ? battery.charging
                    ? "Charging"
                    : lowBattery
                      ? "Plug in now"
                      : "Not charging"
                  : "Keep your charger nearby"}
              </small>
            </span>
          </div>
          <div className={`ax-stt${fullscreen ? "" : " ax-stt--w"}`}>
            <span className="ax-ic">
              <Maximize size={17} aria-hidden="true" />
            </span>
            <span>
              <b>Full screen: {fullscreen ? "on" : "off"}</b>
              <small>Stay in this window until you submit</small>
            </span>
          </div>
          <div className={`ax-stt${foulCount ? " ax-stt--w" : ""}`}>
            <span className="ax-ic">
              <ShieldCheck size={17} aria-hidden="true" />
            </span>
            <span>
              <b>Integrity: {foulCount ? `${foulCount} ${foulCount === 1 ? "event" : "events"}` : "no issues"}</b>
              <small>{foulCount ? "Recorded and shown to the recruiter" : "Nothing recorded so far"}</small>
            </span>
          </div>
          <p className="hr-fine">
            Leaving this window, leaving full screen and paste attempts are recorded and shown to {p.company}. Your
            answers save every few seconds, so a dropped connection loses nothing.
          </p>
        </aside>
      </div>

      <dialog ref={dialog} className="ax-foul" aria-labelledby="foul-h" onClose={() => setFoul(null)}>
        {foul && (
          <>
            <h2 id="foul-h">
              <AlertTriangle size={20} aria-hidden="true" style={{ verticalAlign: "-3px" }} />{" "}
              {foul.kind === "camera_off"
                ? "Your camera stopped"
                : foul.kind === "screen_off"
                  ? "You stopped sharing your screen"
                  : foul.kind === "paste"
                    ? "Paste is not allowed"
                    : foul.kind === "fullscreen_exit"
                      ? "You left full screen"
                      : foul.kind === "large_input"
                        ? "A large block of text appeared"
                        : "You left the assessment"}
            </h2>
            <p style={{ margin: 0 }}>
              {foul.kind === "camera_off" || foul.kind === "screen_off"
                ? "The recruiter asked for this check during the whole assessment. It has been recorded; turn it back on to continue."
                : foul.kind === "blur"
                  ? "Your screen switched to another tab, window or app while the test was running. This is not allowed, and it has been recorded."
                  : foul.kind === "paste"
                    ? "Pasting into answers is turned off. Nothing was pasted, and the attempt has been recorded."
                    : foul.kind === "fullscreen_exit"
                      ? "The test must stay in full screen. Leaving it has been recorded."
                      : "Over 200 characters arrived at once. This has been recorded in case it was pasted another way."}{" "}
              {p.company} will see it.
            </p>
            <dl>
              <dt>What happened</dt>
              <dd>{EVENT_TEXT[foul.kind]}</dd>
              <dt>When</dt>
              <dd>
                {foul.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                {foul.seconds ? `, for ${foul.seconds} seconds` : ""}
              </dd>
              <dt>On question</dt>
              <dd>
                {foul.question} of {p.items.length}
              </dd>
              <dt>Timer</dt>
              <dd>Kept running, {fmt(left)} left</dd>
            </dl>
            <div className="ax-count">
              <span>Times recorded</span>
              {Array.from({ length: ALERT_AT }, (_, k) => (
                <i key={k} className={k < foul.count ? "on" : ""} />
              ))}
              <span>
                {foul.count >= ALERT_AT
                  ? `${foul.count} recorded. ${p.company} has been told.`
                  : `${foul.count} of ${ALERT_AT}. On the ${ALERT_AT}rd, ${p.company} is told straight away.`}
              </span>
            </div>
            <p className="hr-fine" style={{ margin: "0 0 14px" }}>
              It is not an automatic fail. If something outside your control caused it, such as a call or a pop-up, you
              can explain in a note after you submit.
            </p>
            <button
              type="button"
              className="sp-btn sp-btn--primary"
              style={{ width: "100%" }}
              autoFocus
              onClick={() => {
                dialog.current?.close();
                void document.documentElement.requestFullscreen?.().catch(() => undefined);
              }}
            >
              Return to the assessment
            </button>
          </>
        )}
      </dialog>

      <dialog
        ref={sheet}
        className="ax-sheet"
        aria-labelledby="sheet-h"
        onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
      >
        <div className="ax-sheet-h">
          <h2 id="sheet-h">Questions</h2>
          <span className="hr-fine">
            {answered} of {p.items.length} answered
          </span>
          <button type="button" className="ax-sheet-x" onClick={() => sheet.current?.close()} aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <QuestionMap questions={mapQuestions} at={at} onPick={pick} />
      </dialog>

      {ending && (
        <div className="ax-end" role="alertdialog" aria-modal="true" aria-labelledby="ax-end-h" aria-live="assertive">
          <div className="ax-end-card">
            {ending.state === "saving" && <span className="ax-end-spin" aria-hidden="true" />}
            <h2 id="ax-end-h">
              {ending.state === "error"
                ? ending.by === "time"
                  ? "Time is up"
                  : "Not submitted yet"
                : ending.by === "time"
                  ? "Time is up"
                  : ending.state === "done"
                    ? "Submitted"
                    : "Submitting your answers"}
            </h2>
            <p>
              {ending.state === "saving"
                ? ending.by === "time"
                  ? "Your answers are being submitted for you. Please keep this page open for a moment."
                  : "Sending your answers. Please keep this page open for a moment."
                : ending.state === "done"
                  ? `Your answers are with ${p.company}. Taking you to your receipt…`
                  : ending.error}
            </p>
            {ending.state === "done" && (
              <a href={receipt} className="sp-btn sp-btn--primary">
                See my receipt
              </a>
            )}
            {ending.state === "error" &&
              (ending.by === "time" ? (
                <a href={receipt} className="sp-btn sp-btn--primary">
                  Go to my receipt
                </a>
              ) : (
                <div className="ax-end-actions">
                  <button type="button" className="sp-btn sp-btn--ghost" onClick={() => setEnding(null)}>
                    Back to the questions
                  </button>
                  <button type="button" className="sp-btn sp-btn--primary" onClick={() => void finish("you")}>
                    Try again
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={asking}
        title="Submit your answers?"
        body={[
          `${answered} of ${p.items.length} answered.`,
          unanswered.length
            ? `Not answered: ${unanswered.length === 1 ? "question" : "questions"} ${numberList(unanswered)}. They get no points.`
            : "",
          flaggedAt.length
            ? `You flagged ${flaggedAt.length === 1 ? "question" : "questions"} ${numberList(flaggedAt)} to check.`
            : "",
          "You cannot change answers after submitting.",
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel="Submit"
        pending={submitting}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          void finish("you");
        }}
      />
    </div>
  );
  if (!p.strict.camera && !p.strict.screen) return exam;
  return (
    <StrictChecks inviteId={p.inviteId} need={p.strict} onStopped={(k) => void record(k)}>
      {exam}
    </StrictChecks>
  );
}
