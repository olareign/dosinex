"use client";

import { type OnlineVideos, SCRIPT_MAX, type VideoAllowance } from "@dosinex/recall";
import type { Pass } from "@dosinex/recall/admin";
import { ArrowDown, Cloud, FileUp, Pause, Play, RotateCcw, Share2, SquareCheck, Trash2, Video, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { readScriptFile } from "@/lib/actions";
import { type Backdrop, BACKDROPS, isBackdrop, pictureOf, Stage } from "@/lib/backdrop";
import { cameraProblem, canFilm, Filming, type Mark, openCamera, type Size } from "@/lib/film";
import { type Glide, glideFrom, hear, steady, withVoice } from "@/lib/glide";
import { CALM, readingTime, readScript, type Script, shortEnding, wrapUpAt } from "@/lib/script";
import { fileName, type Saved, savedVideos, saveVideo, removeVideo, saySize } from "@/lib/shelf";
import { listenHere } from "@/lib/speech";
import { clock } from "@/lib/words";
import type { Listener } from "@/lib/listen";
import { useFeedback } from "./feedback";
import { KeepOnline, OnlineShelf } from "./online-videos";
import { DownloadVideo, Lengths, VideoUse } from "./video-plan";
import { ScriptView } from "./script-view";
import { ShapeCorner } from "./shape-corner";
import { Day, Field, Segments, Spinner, useJob } from "./ui";

type Story = { id: string; title: string; body: string };
type Plan = { title: string; text: string; ending: string; limit: string; move: "voice" | "pace" };
const EMPTY: Plan = { title: "", text: "", ending: "", limit: "60", move: "voice" };

// On iPhone and iPad a second listener takes the microphone away from the camera, so the script keeps a steady pace.
const oneMicrophone = () =>
  /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function Recorder({
  owner,
  demo,
  open,
  online,
  can,
  passes,
  canKeep,
  backdrops,
  stories,
  children,
}: {
  owner: string;
  demo: boolean;
  open: boolean;
  online: OnlineVideos;
  /** The length, downloads and online space of this person's plan. */
  can: VideoAllowance;
  /** What a longer video would take. */
  passes: Pass[];
  /** Whether a copy of a video can be kept online now. */
  canKeep: boolean;
  /** Whether the background may be changed. */
  backdrops: boolean;
  stories: Story[];
  /** What to say instead when recording is not open to this person. */
  children: ReactNode;
}) {
  const [plan, setPlan] = useState<Plan>(EMPTY);
  const [filming, setFilming] = useState(false);
  const [videos, setVideos] = useState<Saved[] | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const key = `recall-script-${owner}`;
  const kept = new Set(online.items.map((v) => v.key));
  const had = new Set(online.downloaded);
  // A length kept from before may be longer than the plan allows now.
  const limit = Math.min(Number(plan.limit) || 60, can.minutes * 60);

  const read = useCallback(
    () =>
      savedVideos(owner)
        .then(setVideos)
        .catch(() => {
          setVideos([]);
          setProblem("This browser does not let Recall keep videos. You can still record one and download it.");
        }),
    [owner],
  );
  useEffect(() => {
    void read();
    try {
      const was = sessionStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser holds the draft; the server cannot see it
      if (was) setPlan({ ...EMPTY, ...(JSON.parse(was) as Plan) });
      // Following a voice is a big download the first time, which a phone may be paying for.
      else if (matchMedia("(pointer: coarse)").matches) setPlan({ ...EMPTY, move: "pace" });
    } catch {
      // A draft that cannot be read is only a lost convenience.
    }
  }, [read, key]);
  const change = (part: Partial<Plan>) => {
    const next = { ...plan, ...part };
    setPlan(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private windows may refuse. The script is still on the page.
    }
  };

  const keep = async (films: { data: Blob; seconds: number }[]) => {
    const createdAt = new Date().toISOString();
    const made: Saved[] = films.map((f, i) => ({
      id: crypto.randomUUID(),
      owner,
      demo,
      title: (plan.title.trim() || "My video") + (films.length > 1 ? `, piece ${i + 1}` : ""),
      seconds: f.seconds,
      createdAt,
      data: f.data,
    }));
    setFilming(false);
    setFresh(made[0]?.id ?? null);
    setProblem(
      films.length > 1
        ? "This browser could not join the pieces into one video, so each piece is below."
        : films.length
          ? ""
          : "Nothing was recorded. Try again.",
    );
    try {
      for (const v of made) await saveVideo(v);
      await read();
    } catch {
      setVideos((old) => [...made, ...(old ?? [])]);
      if (made.length)
        setProblem("There is no room to keep this video on the device. Download it now, before you leave this page.");
    }
  };

  if (filming)
    return (
      <Booth
        plan={plan}
        size={{ seconds: limit, space: can.space.ofBytes }}
        backdrops={backdrops}
        onDone={(films) => void keep(films)}
        onLeave={() => setFilming(false)}
      />
    );
  return (
    <div className="stack wide" aria-busy={videos === null}>
      {problem && (
        <p className="note warnn" role="alert">
          {problem}
        </p>
      )}
      {fresh && videos && (
        <ul>
          {videos
            .filter((v) => v.id === fresh)
            .map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                isNew
                online={kept.has(v.id)}
                free={had.has(v.id) || !can.downloads}
                left={can.downloads?.left ?? 0}
                canKeep={canKeep}
                gone={() => (setFresh(null), void read())}
                again={() => setFilming(true)}
              />
            ))}
        </ul>
      )}
      {open ? (
        <>
          <VideoUse can={can} />
          <ScriptForm
            plan={plan}
            limit={limit}
            can={can}
            passes={passes}
            change={change}
            stories={stories}
            start={() => setFilming(true)}
          />
        </>
      ) : (
        <section className="card stack">{children}</section>
      )}
      {videos === null ? (
        <div className="sk" style={{ minHeight: 160 }} role="status" aria-label="Loading your videos" />
      ) : (
        videos.some((v) => v.id !== fresh) && (
          <section className="stack" aria-labelledby="saved">
            <div>
              <h2 id="saved">Saved on this device</h2>
              <p className="mut small">They stay until you delete them, or clear this browser’s data.</p>
            </div>
            <ul className="videos">
              {videos
                .filter((v) => v.id !== fresh)
                .map((v) => (
                  <VideoCard
                    key={v.id}
                    video={v}
                    online={kept.has(v.id)}
                    free={had.has(v.id) || !can.downloads}
                    left={can.downloads?.left ?? 0}
                    canKeep={canKeep}
                    gone={() => void read()}
                  />
                ))}
            </ul>
          </section>
        )
      )}
      <OnlineShelf videos={online} can={can} />
    </div>
  );
}

function ScriptForm({
  plan,
  limit,
  can,
  passes,
  change,
  stories,
  start,
}: {
  plan: Plan;
  limit: number;
  can: VideoAllowance;
  passes: Pass[];
  change: (p: Partial<Plan>) => void;
  stories: Story[];
  start: () => void;
}) {
  const { busy, run } = useJob();
  const { confirm } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const script = readScript(plan.text);
  const time = readingTime(script.words.length);
  const over = script.words.length > 0 && time > limit;
  // The ending follows the script until the person writes their own.
  const put = (text: string, more: Partial<Plan> = {}) => {
    setError("");
    change({ text, ...(plan.ending === shortEnding(plan.text) && { ending: shortEnding(text) }), ...more });
  };
  const replace = async () =>
    !plan.text.trim() ||
    confirm({
      title: "Replace your script?",
      body: "What you wrote in the script box goes. Your saved videos stay.",
      yes: "Replace it",
    });
  return (
    <form
      className="two"
      aria-label="Set up the video"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!script.words.length) return setError("Write or paste your script first");
        if (!canFilm())
          return setError("This browser cannot record video. Open Recall in Chrome, Edge, Firefox or Safari.");
        start();
      }}
    >
      <section className="card stack writer">
        <Field
          label="What is the video"
          name="title"
          placeholder="Introduction for Harbour Pay"
          value={plan.title}
          max={100}
          onChange={(title) => change({ title })}
        />
        <Field
          label="Your script"
          name="text"
          area
          rows={11}
          placeholder="Write what you want to say. Leave an empty line between parts, so you can do one part again."
          value={plan.text}
          max={SCRIPT_MAX}
          onChange={(text) => put(text)}
          error={error}
        />
        <div className="btns">
          <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Spinner /> : <FileUp size={17} aria-hidden />} Use a file
          </button>
          <input
            ref={input}
            type="file"
            hidden
            aria-label="Script file"
            accept=".txt,.md,.docx,.pdf"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file || !(await replace())) return;
              const form = new FormData();
              form.set("file", file);
              run(
                () => readScriptFile(form),
                (r) => put(r.text),
                (r) => setError(r.message),
              );
            }}
          />
          {stories.length > 0 && (
            <label className="story">
              <span className="sr">Start from a story</span>
              <select
                className="input"
                value=""
                onChange={async (e) => {
                  const s = stories.find((x) => x.id === e.target.value);
                  if (s && (await replace())) put(s.body || s.title, plan.title ? {} : { title: s.title });
                }}
              >
                <option value="">Start from a story</option>
                {stories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </section>
      <section className="card stack" style={{ alignContent: "start" }}>
        <Lengths value={limit} can={can} passes={passes} onChange={(s) => change({ limit: String(s) })} />
        <p className={over ? "note warnn" : "mut"} role="status">
          {!script.words.length
            ? "Recall works out how long your script takes to read."
            : over
              ? `This takes about ${clock(time)} to read, over your ${clock(limit)} limit. Shorten it, or your short ending takes over near the end.`
              : `This takes about ${clock(time)} to read.`}
        </p>
        <Field
          label="Short ending"
          name="ending"
          area
          rows={3}
          placeholder="Thank you for watching. I would love to talk."
          hint="Shown when time is nearly up and there is script left."
          value={plan.ending}
          max={400}
          onChange={(ending) => change({ ending })}
        />
        <Segments
          label="How the script moves"
          value={plan.move}
          options={[
            ["voice", "With my voice"],
            ["pace", "Steady pace"],
          ]}
          onChange={(move) => change({ move })}
        />
        {plan.move === "voice" && (
          <p className="mut small">
            The first time, this downloads about 165 MB to this device. After that it works without sending your voice
            anywhere.
          </p>
        )}
        <button type="submit" className="btn primary" style={{ minHeight: 50 }}>
          <Video size={18} aria-hidden /> Open the camera
        </button>
        <p className="mut small">Nothing records until you say so. Your script never shows in the video.</p>
      </section>
    </form>
  );
}

type Phase = "opening" | "ready" | "count" | "rolling" | "paused" | "joining" | "refused";
type Ear = "off" | "loading" | "on";
const KEPT_BACKDROP = "recall-backdrop";
/** The camera with the script beside it. */
function Booth({
  plan,
  size,
  backdrops,
  onDone,
  onLeave,
}: {
  plan: Plan;
  size: Size;
  backdrops: boolean;
  onDone: (films: { data: Blob; seconds: number }[]) => void;
  onLeave: () => void;
}) {
  const { confirm } = useFeedback();
  const [main] = useState(() => readScript(plan.text));
  const [ending] = useState(() => readScript(plan.ending));
  // Fixed when the camera opens. A pass that ends halfway must not restart a recording.
  const [fixed] = useState(size);
  const limit = fixed.seconds;
  const [phase, setPhase] = useState<Phase>("opening");
  const [note, setNote] = useState("");
  const [count, setCount] = useState(3);
  const [seconds, setSeconds] = useState(0);
  const [at, setAt] = useState(0);
  const [short, setShort] = useState(false);
  const [voice, setVoice] = useState(plan.move === "voice");
  const [pace, setPace] = useState(CALM);
  const [ear, setEar] = useState<Ear>("off");
  const [loaded, setLoaded] = useState(0);
  const view = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const film = useRef<Filming | null>(null);
  const listener = useRef<Listener | null>(null);
  const marks = useRef<Mark[]>([]);
  const said = useRef("");
  /** How many of the words being worked out now came before the reader jumped, and no longer count. */
  const skip = useRef(0);
  const liveNow = useRef("");
  const glide = useRef<Glide>(glideFrom(0, 0));
  const place = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const shown = useRef<MediaStreamTrack | null>(null);
  const [backdrop, setBackdrop] = useState<Backdrop>("none");
  /** A background is being got ready. */
  const [dressing, setDressing] = useState<Backdrop | null>(null);
  /** The picture goes through the canvas. It is chosen before recording, because one film cannot change its source. */
  const [staged, setStaged] = useState(false);
  const gone = useRef(false);
  // What timers and the listener need to know without being set up again.
  const now = useRef({ at, short, voice, pace, phase, ear });
  useEffect(() => {
    now.current = { at, short, voice, pace, phase, ear };
  });

  const script: Script = short ? ending : main;
  const line = script.lines.findIndex((l) => l.to > at);
  const here = script.lines[line === -1 ? script.lines.length - 1 : line];
  const part = here?.part ?? 0;

  /** Moves the script to a word, and forgets what was said before it. */
  const jump = useCallback((word: number) => {
    glide.current = glideFrom(word, performance.now(), glide.current.pace);
    place.current = word;
    said.current = "";
    skip.current = liveNow.current.split(/\s+/).filter(Boolean).length;
    setAt(word);
  }, []);

  const lost = useCallback(() => {
    setPhase("paused");
    setNote("The camera stopped. What you recorded so far is kept. Carry on, or finish here.");
  }, []);
  const camera = useCallback(async () => {
    if (stream.current?.getTracks().every((t) => t.readyState === "live")) return true;
    try {
      const s = await openCamera(limit);
      if (gone.current) return (s.getTracks().forEach((t) => t.stop()), false);
      stream.current = s;
      if (view.current) {
        view.current.srcObject = s;
        void view.current.play().catch(() => undefined);
      }
      return true;
    } catch (err) {
      if (!gone.current) setNote(cameraProblem(err));
      return false;
    }
  }, [limit]);
  const listen = useCallback(async () => {
    if (listener.current) return;
    if (oneMicrophone()) {
      setVoice(false);
      return setNote("On this device the script moves at a steady pace. Tap it to move on yourself.");
    }
    setEar("loading");
    const quiet = () => {
      listener.current = null;
      setEar("off");
      setVoice(false);
      setNote("The script cannot follow your voice right now, so it moves at a steady pace. Recording carries on.");
    };
    const move = (live: string) => {
      const n = now.current;
      liveNow.current = live;
      const words = live.split(/\s+/).filter(Boolean).slice(skip.current).join(" ");
      if (n.voice && n.phase === "rolling")
        glide.current = hear(
          glide.current,
          (n.short ? ending : main).words,
          `${said.current} ${words}`,
          performance.now(),
        );
    };
    try {
      const l = await listenHere([], setLoaded, {
        onOpen: () => undefined,
        onText: move,
        onLine: (t) => {
          move(t);
          const words = t.split(/\s+/).filter(Boolean).slice(skip.current).join(" ");
          said.current = `${said.current} ${words}`.slice(-200);
          liveNow.current = "";
          skip.current = 0;
        },
        onLost: () => !gone.current && quiet(),
      });
      if (gone.current) return l.close();
      listener.current = l;
      setEar("on");
    } catch {
      if (!gone.current) quiet();
    }
  }, [ending, main]);

  const dress = useCallback(async (id: Backdrop) => {
    if (!stage.current) {
      if (id === "none" || !view.current || !canvas.current) return;
      stage.current = new Stage(view.current, canvas.current, () => {
        if (gone.current) return;
        setBackdrop("none");
        setNote("The background stopped working, so your own room shows. Choose it again, or carry on without it.");
        // Nobody's room is filmed without them knowing.
        if (now.current.phase === "rolling") {
          film.current!.cut();
          setSeconds(film.current!.seconds);
          setPhase("paused");
        }
      });
    }
    setNote("");
    setDressing(id);
    try {
      await stage.current.choose(id);
      if (gone.current) return;
      setStaged(true);
      setBackdrop(id);
      try {
        localStorage.setItem(KEPT_BACKDROP, id);
      } catch {
        // Only remembered for next time.
      }
    } catch (err) {
      console.error("[backdrop]", err instanceof Error ? err.message.slice(0, 120) : "failed");
      if (!gone.current) setNote("That background could not be loaded. Check your connection, or record without it.");
    } finally {
      if (!gone.current) setDressing(null);
    }
  }, []);

  // The box takes the whole screen, so what is behind it must not scroll or take the keys.
  useEffect(() => {
    gone.current = false;
    film.current = new Filming(lost, fixed);
    marks.current = [];
    void camera().then((ok) => {
      if (gone.current) return;
      setPhase(ok ? "ready" : "refused");
      if (ok && now.current.voice) void listen();
      if (!ok || !backdrops) return;
      try {
        const kept = localStorage.getItem(KEPT_BACKDROP);
        if (isBackdrop(kept) && kept !== "none") void dress(kept);
      } catch {
        // Nothing was kept.
      }
    });
    box.current?.focus();
    document.documentElement.style.overflow = "hidden";
    return () => {
      gone.current = true;
      document.documentElement.style.overflow = "";
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      listener.current?.close();
      listener.current = null;
      stage.current?.close();
      stage.current = null;
      shown.current?.stop();
    };
  }, [backdrops, camera, dress, fixed, listen, lost]);

  const finish = useCallback(async () => {
    setPhase("joining");
    const films = await film.current!.finish();
    onDone(films);
  }, [onDone]);

  // Three, two, one.
  useEffect(() => {
    if (phase !== "count") return;
    const t = setTimeout(() => {
      if (count > 1) return setCount(count - 1);
      if (!stream.current) return;
      try {
        let source = stream.current;
        if (staged) {
          shown.current?.stop();
          shown.current = canvas.current!.captureStream(30).getVideoTracks()[0]!;
          source = new MediaStream([shown.current, ...stream.current.getAudioTracks()]);
        }
        film.current!.roll(source);
        jump(place.current);
        setNote("");
        setPhase("rolling");
      } catch {
        setPhase("paused");
        setNote("Recording could not start in this browser. Try again, or use Chrome, Edge, Firefox or Safari.");
      }
    }, 800);
    return () => clearTimeout(t);
  }, [phase, count, staged, jump]);

  // The clock, the steady pace, the short ending and the limit.
  useEffect(() => {
    if (phase !== "rolling") return;
    let last = performance.now();
    const t = setInterval(() => {
      const time = performance.now();
      const n = now.current;
      const s = film.current!.seconds;
      setSeconds(s);
      if (s >= limit) return void finish();
      const words = (n.short ? ending : main).words.length;
      const passed = time - last;
      last = time;
      // Until it can hear, the script keeps moving by itself.
      glide.current =
        n.voice && n.ear === "on"
          ? withVoice(glide.current, words, time, passed)
          : steady(glide.current, words, passed, n.pace);
      place.current = glide.current.at;
      setAt(place.current);
      const left = limit - s;
      if (
        !n.short &&
        ending.words.length > 0 &&
        left <= wrapUpAt(limit, ending.words.length) &&
        readingTime(main.words.length - n.at) > left
      ) {
        setShort(true);
        jump(0);
      }
    }, 100);
    return () => clearInterval(t);
  }, [phase, limit, ending, main, finish, jump]);

  // Where each part of the script began in the video, so it can be done again.
  useEffect(() => {
    if (phase === "rolling" && !short) marks.current[part] ??= film.current!.mark();
  }, [phase, part, short]);

  useEffect(() => {
    if (phase !== "rolling" && phase !== "paused" && phase !== "joining") return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stay);
    return () => removeEventListener("beforeunload", stay);
  }, [phase]);

  const roll = async () => {
    if (!(await camera())) return;
    setNote("");
    setCount(3);
    setPhase("count");
  };
  const pause = () => {
    film.current!.cut();
    setSeconds(film.current!.seconds);
    setPhase("paused");
  };
  const partAgain = () => {
    // During the short ending, the part to do again is the one it cut into.
    const from = Math.min(short ? marks.current.length - 1 : part, marks.current.length - 1);
    const mark = marks.current[from];
    if (!mark) return;
    film.current!.backTo(mark);
    marks.current = marks.current.slice(0, from);
    setShort(false);
    jump(main.lines.find((l) => l.part === from)?.from ?? 0);
    setSeconds(film.current!.seconds);
    void roll();
  };
  const next = () => here && jump(here.to);
  const leave = async () => {
    if (
      seconds < 1 ||
      (await confirm({
        title: "Leave without saving?",
        body: `The ${clock(seconds)} you recorded is deleted. Your script stays.`,
        yes: "Leave",
        danger: true,
      }))
    )
      onLeave();
  };
  const left = Math.max(0, Math.ceil(limit - seconds));
  const started = seconds > 0;
  return (
    <div
      ref={box}
      className="booth"
      role="dialog"
      aria-modal="true"
      aria-label="Recording"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === " " && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) {
          e.preventDefault();
          next();
        }
        // Keeps the keys inside: nothing behind this screen can be seen.
        if (e.key === "Tab") {
          const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input")];
          const edge = e.shiftKey ? all[0] : all.at(-1);
          if (document.activeElement === edge || document.activeElement === e.currentTarget) {
            e.preventDefault();
            (e.shiftKey ? all.at(-1) : all[0])?.focus();
          }
        }
      }}
    >
      <video ref={view} muted playsInline aria-hidden />
      <canvas ref={canvas} hidden={!staged} aria-hidden />
      <div className="btop">
        <button type="button" className="btn icon" onClick={() => void leave()} aria-label="Close the camera">
          <X size={20} aria-hidden />
        </button>
        <span className={`rec ${phase === "rolling" ? "on" : ""}`}>
          {phase === "rolling" ? "Recording" : phase === "paused" ? "Paused" : "Not recording"}
        </span>
        <span className={`remain ${left <= 10 && started ? "low" : ""}`}>{clock(left)} left</span>
      </div>
      {phase !== "refused" && phase !== "joining" && here && (
        <div className="lines" data-part={part}>
          <ScriptView key={short ? "ending" : "script"} script={script} place={place} jump={jump} />
          <div className="lfoot">
            <span className={short ? "tag" : undefined} role="status">
              {short
                ? "Short ending"
                : line === -1
                  ? "That is the end of your script"
                  : phase === "ready"
                    ? "Tap any word to start from it"
                    : `Part ${part + 1} of ${script.parts}`}
            </span>
            <button type="button" className="btn lead" disabled={line === -1} onClick={next}>
              Next <ArrowDown size={17} aria-hidden />
            </button>
          </div>
          <ShapeCorner />
        </div>
      )}
      {phase === "count" && (
        <p className="count3" role="status">
          {count}
        </p>
      )}
      {phase === "joining" && (
        <p className="count3 small3" role="status">
          <Spinner /> Finishing your video
        </p>
      )}
      <div className="bend">
        {note && (
          <p className="bnote" role="alert">
            {note}
          </p>
        )}
        {phase === "opening" && (
          <p className="bnote" role="status">
            <Spinner /> Opening the camera
          </p>
        )}
        {phase !== "refused" && phase !== "joining" && phase !== "opening" && (
          <div className="bmove">
            {voice ? (
              <span role="status">
                {ear === "loading"
                  ? `Learning to follow your voice${loaded ? `, ${Math.round(loaded * 100)}%` : ""}. A steady pace until then.`
                  : "Follows your voice"}
              </span>
            ) : (
              <label>
                <span>Pace</span>
                <input
                  type="range"
                  min={90}
                  max={200}
                  step={5}
                  value={pace}
                  onChange={(e) => setPace(Number(e.target.value))}
                  aria-valuetext={`${pace} words a minute`}
                />
              </label>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => {
                setNote("");
                if (!voice) void listen();
                // The pace that was heard is a better start than the one we ship.
                else setPace(Math.round(Math.min(200, glide.current.pace) / 5) * 5);
                setVoice(!voice);
              }}
            >
              {voice ? "Use a steady pace" : "Follow my voice"}
            </button>
          </div>
        )}
        {backdrops && (phase === "ready" || (phase === "paused" && staged)) && (
          <div className="places" role="group" aria-label="Background">
            {BACKDROPS.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={(dressing ?? backdrop) === b.id}
                disabled={dressing !== null}
                onClick={() => void dress(b.id)}
              >
                <span
                  className={b.id === "blur" ? "blur" : undefined}
                  style={
                    b.id === "none" || b.id === "blur" ? undefined : { backgroundImage: `url(${pictureOf(b.id)})` }
                  }
                >
                  {dressing === b.id && <Spinner />}
                </span>
                {b.name}
              </button>
            ))}
          </div>
        )}
        <div className="bbtns">
          {phase === "refused" && (
            <button
              type="button"
              className="btn lead"
              onClick={() => {
                setNote("");
                setPhase("opening");
                void camera().then((ok) => setPhase(ok ? "ready" : "refused"));
              }}
            >
              Try again
            </button>
          )}
          {phase === "ready" && (
            <button type="button" className="btn lead" disabled={dressing !== null} onClick={() => void roll()}>
              <Video size={18} aria-hidden /> Start recording
            </button>
          )}
          {phase === "rolling" && (
            <button type="button" className="btn" onClick={pause}>
              <Pause size={18} aria-hidden /> Pause
            </button>
          )}
          {phase === "paused" && (
            <button type="button" className="btn lead" disabled={dressing !== null} onClick={() => void roll()}>
              <Play size={18} aria-hidden /> Carry on
            </button>
          )}
          {(phase === "rolling" || phase === "paused") && (
            <>
              <button type="button" className="btn" onClick={partAgain}>
                <RotateCcw size={18} aria-hidden /> This part again
              </button>
              <button type="button" className={phase === "rolling" ? "btn lead" : "btn"} onClick={() => void finish()}>
                <SquareCheck size={18} aria-hidden /> Finish
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function VideoCard({
  video,
  isNew,
  online,
  free,
  left,
  canKeep,
  gone,
  again,
}: {
  video: Saved;
  isNew?: boolean;
  /** There is a copy online already. */
  online: boolean;
  /** Downloading it takes nothing: it was counted before, or nothing is. */
  free: boolean;
  left: number;
  canKeep: boolean;
  gone: () => void;
  again?: () => void;
}) {
  const { confirm, toast } = useFeedback();
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(video.data);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is made here and must be let go again
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [video.data]);
  const name = fileName(video.title, video.data.type);
  const file = () => new File([video.data], name, { type: video.data.type });
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows whether it can share a file
    setCanShare(matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [file()] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked once for each video
  }, [video.id]);
  const remove = async () => {
    const yes = await confirm({
      title: "Delete this video?",
      body: online
        ? "It goes from this device. The copy you keep online stays."
        : "It is only on this device, so it cannot be brought back. Download it first if you may need it.",
      yes: "Delete video",
      danger: true,
    });
    if (!yes) return;
    try {
      await removeVideo(video.id);
      toast("Video deleted");
      gone();
    } catch {
      toast("The video could not be deleted. Try again.", true);
    }
  };
  return (
    <li className={`card video ${isNew ? "isnew" : ""}`}>
      {url && <video src={url} controls playsInline preload="metadata" aria-label={video.title} />}
      <div className="stack">
        <div>
          {isNew ? <h2 className="wrap">{video.title} is ready</h2> : <h3 className="wrap">{video.title}</h3>}
          <p className="mut small">
            {clock(video.seconds)}, {saySize(video.data.size)}, <Day at={video.createdAt} />
          </p>
        </div>
        {isNew && !online && <p>Watch it once. It is saved on this device and has not been sent anywhere.</p>}
        {online && (
          <p className="mut small">
            <Cloud size={15} aria-hidden /> Kept online too
          </p>
        )}
        <div className="btns">
          <DownloadVideo id={video.id} url={url} name={name} free={free} left={left} lead={isNew} />
          {/* Sharing hands over the file too, so it waits until the download is counted. */}
          {canShare && free && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                // Closing the share sheet is not a failure.
                void navigator
                  .share({ files: [file()], title: video.title })
                  .catch(
                    (e: Error) => e.name !== "AbortError" && toast("Sharing did not work. Download it instead.", true),
                  )
              }
            >
              <Share2 size={17} aria-hidden /> Share
            </button>
          )}
          {canKeep && !online && <KeepOnline video={video} />}
          {again && (
            <button type="button" className="btn" onClick={again}>
              <RotateCcw size={17} aria-hidden /> Record again
            </button>
          )}
          <button type="button" className="btn" onClick={() => void remove()}>
            <Trash2 size={17} aria-hidden /> Delete
          </button>
        </div>
      </div>
    </li>
  );
}
