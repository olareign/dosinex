"use client";

import {
  type Call,
  type CallHelp,
  type CallMoment,
  CodeLanguage,
  HELP_BASIS,
  languagesFor,
  mayBeQuestion,
  type Picture,
  plainSay,
  sayLines,
  SAMPLE_CALL,
  SAMPLE_EXERCISE,
  sayTime,
  SEEN_BYTES,
  SEEN_MOST,
  showIn,
} from "@dosinex/recall";
import type { Speed } from "@dosinex/recall";
import type { CardPress } from "@dosinex/recall/extension";
import { ChevronLeft, ChevronRight, Copy, FileText, LoaderCircle, Radio, RotateCw, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  beatCall,
  endCall,
  recode,
  liveDetails,
  liveWorkspace,
  workspaceCall,
  workspaceCvText,
  sendCv,
  deleteCall,
} from "@/lib/actions";
import { canShare, forget, rememberSpeaker, useCallListener } from "@/lib/call";
import type { WorkspaceRequest, WorkspaceReply } from "@dosinex/recall/extension";
import { relatedSuggestions } from "@/lib/desktop-suggestions";
import { desktopApp, useEars } from "@/lib/ears";
import { type CallKey, useCallKeys, useKeysWanted } from "@/lib/keys";
import { helpLive } from "@/lib/live";
import { isJustOpened, takeOpened } from "@/lib/opened";
import { canSee, type Snap, snapFile, useScreen } from "@/lib/shot";
import type { HeardLine } from "@/lib/voices";
import { clock } from "@/lib/words";
import { Dock, PictureSheet } from "./call-dock";
import { useFeedback } from "./feedback";
import { COUNTDOWN, Ending, endsIn } from "./hours";
import { PlannedView } from "./planned";
import { Said } from "./said";
import { Spiral } from "./spiral";
import { useJob } from "./ui";
import "./call.css";

/** Listening already waits until they have finished. This only joins lines that arrive together. */
const SETTLE = 100;
const BEAT = 30_000;
const gettingReady = (progress: number) =>
  progress > 0 && progress < 1 ? `Getting the listener ready, ${Math.round(progress * 100)}%` : "Starting";
/** How often the desktop app asks for the sound again by itself, before the person has to press. */
const RETRIES = 3;
/** The newest earlier screenshots that fit through together. */
const fitSeen = (all: Picture[]): Picture[] => {
  const out: Picture[] = [];
  let size = 0;
  for (const p of [...all].reverse()) {
    if (size + p.data.length > SEEN_BYTES) break;
    size += p.data.length;
    out.unshift(p);
  }
  return out;
};
const BROKEN = "The connection dropped. Recall is connecting again, and keeps what is said meanwhile.";
/** The last lines that go along with a question, so a follow-up is understood. */
const HEARD = 24;
/** And what the person said about themselves before that, so a fact they put right early on still counts later. */
const OWN = 50;
const toSend = (all: HeardLine[]) =>
  [
    ...all
      .slice(0, -HEARD)
      .filter((l) => l.who === "me" && l.text.length > 40)
      .slice(-OWN),
    ...all.slice(-HEARD),
  ].map(({ who, text }) => ({ who, text }));

/** A screenshot waiting to be sent, being read, or not read. */
type Shot = { id: string; state: "reading" | "ready" | "failed" };
/** The exercise in the made-up call. */
const EXERCISE = "/opening/exercise.jpg";
/** A person who closes the browser's own question about sharing has not run into a problem. */
const refused = (err: unknown) =>
  err instanceof Error && ["NotAllowedError", "AbortError", "InvalidStateError"].includes(err.name);

/** Where the field of work picked on the desktop card is kept between calls. */
const FIELD_KEPT = "recall-field";

export function LiveCall({
  first,
  voice,
  shots,
  desktop,
  hide,
  speed = null,
  fields = [],
  passTotal = 0,
}: {
  first: Call;
  voice: boolean;
  shots: boolean;
  /** The desktop app may take part. */
  desktop: boolean;
  /** It may keep its card out of a shared screen. */
  hide: boolean;
  /** The speed a call starts on, when the desktop card offers speeds. */
  speed?: Speed | null;
  /** The fields of work the desktop card offers. */
  fields?: string[];
  passTotal?: number;
}) {
  const [call, setCall] = useState(first);
  // The page may bring a newer version while the call is still ahead, such as a new time or a story just added.
  if (call.plannedFor && first.plannedFor)
    return <PlannedView call={first} voice={voice} see={shots} started={setCall} />;
  return (
    <OnCall
      call={call}
      voice={voice}
      see={shots}
      desktop={desktop}
      hide={hide}
      speed={speed}
      fields={fields}
      passTotal={passTotal}
    />
  );
}

function OnCall({
  call,
  voice,
  see,
  desktop,
  hide,
  speed: startSpeed,
  fields,
  passTotal,
}: {
  call: Call;
  voice: boolean;
  /** Screenshots are on offer. */
  see: boolean;
  desktop: boolean;
  hide: boolean;
  speed: Speed | null;
  fields: string[];
  passTotal: number;
}) {
  const { sample } = call;
  const router = useRouter();
  const { confirm, toast } = useFeedback();
  const [moments, setMoments] = useState<CallMoment[]>(call.moments);
  /** Help that is being written right now. */
  const [writing, setWriting] = useState<Partial<CallHelp> | null>(null);
  const [failed, setFailed] = useState("");
  const [typed, setTyped] = useState("");
  /** Picked on the desktop card. Only the desktop card offers speeds. */
  const [speed, setSpeed] = useState<Speed | null>(startSpeed);
  useEffect(() => {
    const stored = localStorage.getItem("recall-workspace-speed");
    if (startSpeed && (stored === "fast" || stored === "balanced" || stored === "deep")) setSpeed(stored);
  }, [startSpeed]);
  const speedNow = useRef(speed);
  speedNow.current = speed;
  /** Picked or typed on the desktop card, and kept on this computer for the next call. */
  const [field, setField] = useState("");
  useEffect(() => setField(localStorage.getItem(FIELD_KEPT) ?? ""), []);
  const fieldNow = useRef(field);
  fieldNow.current = field;
  const { busy: ending, run } = useJob();
  const going = useRef(false);
  const again = useRef<{ asked: boolean } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const said = useRef<HeardLine[]>([]);
  const helpRef = useRef<(asked: boolean) => void>(() => undefined);
  const [shots, setShots] = useState<Shot[]>([]);
  /** Screenshots waiting to be sent, or to be sent again. They live only here. */
  const pictures = useRef(new Map<string, Picture>());
  /** Screenshots already answered, newest last, so a follow-up about one still has it. Kept in this page only. */
  const answeredShots = useRef<Picture[]>([]);
  const queue = useRef<string[]>([]);
  /** The answer whose code is being turned into another language. */
  const [turning, setTurning] = useState<{ id: string; to: string } | null>(null);
  /** Which answer is on show. Null: the newest, whatever comes. */
  const [at, setAt] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  /** Opened by a press a moment ago, so the page says it is starting from its first picture on. */
  const [arriving, setArriving] = useState(() => isJustOpened(call.id));

  const help = useCallback(
    async (asked: boolean) => {
      clearTimeout(settle.current);
      // One at a time. What comes meanwhile is next, screenshots first.
      if (going.current) {
        if (asked || !queue.current.length) again.current = { asked: asked || !!again.current?.asked };
        return;
      }
      const shot = queue.current.shift();
      const picture = shot && pictures.current.get(shot);
      const lines = toSend(said.current);
      if (!lines.length && !picture) return;
      const mark = (state: Shot["state"]) => setShots((all) => all.map((s) => (s.id === shot ? { ...s, state } : s)));
      going.current = true;
      setFailed("");
      if (asked || picture) {
        setAt(null);
        setWriting({});
      }
      if (picture) mark("reading");
      const r = await helpLive(
        call.id,
        {
          key: crypto.randomUUID(),
          asked,
          lines,
          seen: picture ? [] : fitSeen(answeredShots.current),
          ...(speedNow.current && { speed: speedNow.current }),
          ...(fieldNow.current && fieldNow.current !== "General" && { field: fieldNow.current }),
          ...(picture && { picture, prefer: likes() }),
        },
        (part) => {
          setAt(null);
          setWriting(part);
        },
      );
      going.current = false;
      setWriting(null);
      if (r.ok) {
        const made = r.data;
        if (made) setMoments((m) => [...m, made]);
        if (picture) {
          pictures.current.delete(shot!);
          answeredShots.current = [...answeredShots.current, picture].slice(-SEEN_MOST);
          mark("ready");
        } else if (!made && asked) setFailed("Nothing was asked yet. Press it again after a question.");
      } else if (r.code === "SIGN_IN") return router.push("/sign-in?ended=1");
      else {
        if (picture) mark("failed");
        setFailed(r.message);
      }
      const next = again.current;
      again.current = null;
      if (queue.current.length || next) {
        // A question that waited behind a screenshot still gets its turn.
        if (queue.current.length && next) again.current = next;
        helpRef.current(next?.asked ?? false);
      }
    },
    [call.id, router],
  );
  const turn = async (m: CallMoment, name: string) => {
    const language = CodeLanguage.safeParse(name).data;
    if (!m.code || turning || m.code.language === name) return;
    if (language) like(language);
    const put = (made: CallMoment) => setMoments((all) => all.map((x) => (x.id === m.id ? made : x)));
    const had = showIn(m.code, name);
    // Already written once: it shows at once, and the server is told for the next question about it.
    if (had) put({ ...m, code: had });
    if (!language) return;
    if (!had) setTurning({ id: m.id, to: name });
    setFailed("");
    const r = await recode(call.id, m.id, language).catch(() => null);
    setTurning(null);
    if (had) return;
    if (r?.ok) put(r.data);
    else setFailed(r?.message ?? `The ${name} version did not arrive. Check your connection and press ${name} again.`);
  };
  useEffect(() => {
    helpRef.current = (asked) => void help(asked);
  }, [help]);
  useEffect(() => () => clearTimeout(settle.current), []);

  const [hints] = useState(call.hints);
  const asking = useRef<number[]>([]);
  const onLine = useCallback((line: HeardLine, all: HeardLine[]) => {
    said.current = all;
    if (line.who === "me") return;
    if (mayBeQuestion(line.text)) asking.current.push(line.id);
    if (!asking.current.length) return;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const ids = asking.current;
      asking.current = [];
      // By now it may be known that the person asked it themselves.
      if (said.current.some((l) => ids.includes(l.id) && l.who !== "me")) helpRef.current(false);
    }, SETTLE);
  }, []);
  const screen = useScreen();
  const pressed = useRef<{
    press: (p: CardPress, sure: boolean) => void;
    start: () => void;
    language: (name: string) => void;
    typed: (question: string) => void;
    speed: (to: Speed) => void;
    field: (to: string) => void;
    workspace: (request: WorkspaceRequest) => void;
  }>(null);
  const ears = useEars(desktop, {
    press: (p, sure) => pressed.current?.press(p, sure),
    start: () => pressed.current?.start(),
    language: (name) => pressed.current?.language(name),
    typed: (question) => pressed.current?.typed(question),
    speed: (to) => pressed.current?.speed(to),
    field: (to) => pressed.current?.field(to),
    workspace: (r) => pressed.current?.workspace(r),
  });
  const ear = useCallListener(call.id, hints, voice, see, onLine, screen.adopt, ears.app ? ears.sound : undefined);
  useEffect(() => {
    said.current = ear.lines;
  }, [ear.lines]);

  const { start } = ear;
  // The page this came from may have been scrolled down, and the one after it opens where this one stood.
  useEffect(() => {
    // In braces: newer browsers return a promise here, which React would try to call when the page goes.
    window.scrollTo(0, 0);
  }, []);
  const share = useSyncExternalStore(never, canShare, () => false) && voice && !sample;
  useEffect(() => {
    // The press was on the page before this one. Nobody has to press again here.
    const t = setTimeout(() => {
      const mine = takeOpened(call.id);
      if (mine) void start(mine.hear, mine.screen);
      setArriving(false);
    });
    return () => clearTimeout(t);
  }, [call.id, start]);
  const onSpeaker = () => {
    rememberSpeaker(true);
    void start("mic");
  };

  const on = ear.state === "on" || ear.state === "paused";
  const [sheet, setSheet] = useState(false);
  const { seconds } = ear;
  const send = (snap: Snap) => {
    const id = crypto.randomUUID();
    pictures.current.set(id, snap.picture);
    queue.current.push(id);
    setShots((all) => [...all, { id, state: "reading" }]);
    void help(false);
  };
  const taking = useRef(false);
  /** The card must not cover what the screenshot is of. */
  const uncovered = async () => {
    if (!ears.app) return screen.snap();
    ears.clear(true);
    try {
      await new Promise((r) => setTimeout(r, 500));
      return await screen.snap();
    } finally {
      ears.clear(false);
    }
  };
  /** Takes the picture and sends it, in one press. */
  const shoot = async (from?: File) => {
    if (!see || taking.current) return;
    if (!from && !sample && !canSee()) return setSheet(true);
    setSheet(false);
    taking.current = true;
    try {
      send(
        from
          ? await snapFile(from)
          : sample
            ? await fetch(EXERCISE)
                .then((r) => r.blob())
                .then(snapFile)
            : await uncovered(),
      );
    } catch (err) {
      if (refused(err))
        setFailed("No screen was shared, so there is no screenshot. Click the Screenshot button and pick one.");
      else {
        console.error("[screenshot]", err instanceof Error ? `${err.name}: ${err.message}` : "unknown");
        setFailed(
          from
            ? "That picture could not be opened. Try another one."
            : "The screenshot could not be taken. Press Screenshot again and pick the screen once more.",
        );
        if (!from) screen.close();
      }
    } finally {
      taking.current = false;
    }
  };
  const resend = (id: string) => {
    if (!pictures.current.has(id)) return;
    queue.current.push(id);
    void help(false);
  };
  const float = useFloat();
  /** Live time left on the pass as the server last said, and how far into the call that was. */
  const [told, setTold] = useState<{ left: number; at: number } | null>(null);
  /** The same, counted down between answers. It stands still while paused. */
  const left = told && Math.max(0, told.left - Math.max(0, seconds - told.at));
  const heard = useRef(0);
  useEffect(() => {
    heard.current = ear.seconds;
  }, [ear.seconds]);
  const { stop } = ear;
  const used = left === 0;
  // A lost beat is not a reason to stop: the next one says the whole time again.
  const beat = useCallback(async () => {
    const at = heard.current;
    const r = await beatCall(call.id, at).catch(() => null);
    if (!r?.ok) return;
    const { secondsLeft } = r.data;
    setTold(secondsLeft === null ? null : { left: secondsLeft, at });
    if (secondsLeft === 0) stop();
  }, [call.id, stop]);
  useEffect(() => {
    if (ear.state !== "on" || ear.broken || sample) return;
    // Straight away, so the time left shows from the start, and again the moment it runs out.
    void beat();
    const t = setInterval(() => void beat(), BEAT);
    return () => clearInterval(t);
  }, [beat, ear.state, ear.broken, sample, used]);
  // A screenshot can take time too, also while paused, so the time left is asked for again after each one.
  const shotsRead = moments.filter((m) => m.basis === "screen").length;
  const shotsTold = useRef(shotsRead);
  useEffect(() => {
    if (shotsTold.current === shotsRead) return;
    shotsTold.current = shotsRead;
    if (!sample) void beat();
  }, [beat, sample, shotsRead]);
  const counting = on && left !== null && left > 0 && left <= COUNTDOWN;
  const end = async (sure = false) => {
    if (!sample && !sure) {
      const yes = await confirm({
        title: "End this call?",
        body: "Recall stops listening and writes how it went. The conversation is kept under Past calls, for you alone.",
        yes: "End and see remarks",
      });
      if (!yes) return;
    }
    ear.stop();
    screen.close();
    float.close();
    run(
      () => endCall(call.id, { seconds: ear.seconds, lines: ear.lines.slice(-3000) }),
      () => {
        forget(call.id);
        ears.tell("ended");
        // In the desktop app the call ends on a short card; how it went is read on the website.
        router.replace(desktopApp() ? `/workspace?ended=${encodeURIComponent(call.id)}` : `/past/${call.id}`);
      },
      (r) => {
        setFailed(`${r.message} Your words are still here, so press End again.`);
        // The card is gone by now, so this page is the only place that can say so.
        ears.tell("stuck");
      },
    );
  };
  useEffect(() => {
    if (!on) return;
    // Leaving by accident would stop the listening.
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [on]);

  /** The newest answer, for the card and the shortcuts. */
  const shown = writing ?? moments.at(-1);
  const count = moments.length + (writing ? 1 : 0);
  const place = Math.min(at ?? count - 1, count - 1);
  /** The answer on this page, which may be an earlier one. */
  const seen = place === moments.length ? writing : moments[place];
  const whole = place === moments.length ? undefined : moments[place];
  const go = (to: number) => setAt(to >= count - 1 ? null : Math.max(0, to));
  const copy = async (what: string) => {
    // Only the window in front may use the clipboard.
    const from = float.at?.document.hasFocus() ? float.at : window;
    await from.navigator.clipboard.writeText(what).then(
      () => toast("Copied"),
      () => toast("It could not be copied. Select it and copy it yourself.", true),
    );
  };
  const copyOf = (m: Partial<CallHelp>) => m.code?.text ?? plainSay(m.say ?? "");
  const answer = seen && (
    <Answer
      key={whole?.id ?? "now"}
      help={seen}
      writing={!whole}
      copy={(c) => void copy(c)}
      languages={
        whole && {
          turning: turning?.id === whole.id ? turning.to : "",
          busy: turning !== null,
          turn: (name: string) => void turn(whole, name),
        }
      }
      pages={{ at: place, of: count, go }}
    />
  );
  const [keys] = useKeysWanted();
  const press = (key: CallKey) => {
    if (key === "shot") void shoot();
    else if (key === "help") void help(true);
    else if (key === "pause") ear.pause(ear.state === "on");
    else if (key === "float") void (float.can && !ears.app && float.toggle());
    else if (seen?.say || seen?.code) void copy(copyOf(seen));
  };
  useCallKeys(on && keys, float.at, press);
  const listenAgain = () => (sample ? void start("sample") : share ? void start("share") : onSpeaker());
  const reconnect = () => (on ? ear.renew() : listenAgain());
  const workspace = useRef<Awaited<ReturnType<typeof liveWorkspace>> | null>(null);
  const handleWorkspace = async (request: WorkspaceRequest) => {
    const reply = (data: unknown) => workspaceReply({ kind: request.kind, data } satisfies WorkspaceReply);
    const fail = (message: string) => workspaceReply({ kind: request.kind, error: message });
    try {
      if (request.kind === "details" || request.kind === "history") {
        const r = await liveWorkspace(call.id);
        workspace.current = r;
        if (!r.ok) return fail(r.message);
        return reply({ ...r.data, field: fieldNow.current });
      }
      if (request.kind === "cv") {
        const r = await workspaceCvText(request.id);
        if (!r.ok) return fail(r.message);
        const context = workspace.current?.ok ? workspace.current.data : null;
        return reply({
          text: r.data.text.slice(0, 4000),
          ...relatedSuggestions(r.data.text, context?.fields ?? [], context?.past.map((c) => c.title) ?? []),
        });
      }
      if (request.kind === "delete") {
        const r = await deleteCall(request.id);
        return r.ok ? reply({}) : fail(r.message);
      }
      if (request.kind === "call") {
        const r = await workspaceCall(request.id);
        return r.ok ? reply(r.data) : fail(r.message);
      }
      if (request.kind === "upload") {
        const bytes = Uint8Array.from(atob(request.data), (c) => c.charCodeAt(0));
        const form = new FormData();
        form.set("file", new File([bytes], request.name));
        if (request.replaces) form.set("replaces", request.replaces);
        const r = await sendCv(form, false);
        return r.ok ? reply(r.data.cv) : fail(r.message);
      }
      const r = await liveDetails(call.id, request.details);
      if (!r.ok) return fail(r.message);
      const clean = request.field.trim().slice(0, 60);
      setField(clean);
      if (clean) localStorage.setItem(FIELD_KEPT, clean);
      else localStorage.removeItem(FIELD_KEPT);
      return reply(r.data);
    } catch {
      fail("Recall could not open this panel. Check your connection and try again.");
    }
  };
  useEffect(() => {
    pressed.current = {
      press: (p, sure) => {
        if (p === "shot") void shoot();
        else if (p === "help") void help(true);
        else if (p === "again" || (p === "pause" && ear.lost)) reconnect();
        else if (p === "pause" && !ear.lost) ear.pause(ear.state === "on");
        else void end(sure);
      },
      typed: (text) => {
        ear.add({ who: "them", text });
        void help(true);
      },
      start: listenAgain,
      workspace: (r) => void handleWorkspace(r),
      speed: (to) => startSpeed && setSpeed(to),
      field: (to) => {
        const clean = to.replace(/\s+/g, " ").trim().slice(0, 60);
        setField(clean);
        if (clean) localStorage.setItem(FIELD_KEPT, clean);
        else localStorage.removeItem(FIELD_KEPT);
      },
      language: (name) => {
        const m = moments.at(-1);
        if (m) void turn(m, name);
      },
    };
  });
  const { show, front, keys: takeKeys, tell, listen, workspaceReply } = ears;
  const lostIt = ear.state === "off" && ear.problem !== "";
  useEffect(() => {
    // With a button on the card for it, the page can stay out of the way.
    if (ears.app && !sample) tell(lostIt && !(ear.lost && ears.again) ? "stuck" : "ready");
  }, [ear.lost, ears.again, ears.app, lostIt, sample, tell]);
  const retries = useRef(0);
  useEffect(() => {
    if (!ears.again || sample) return;
    if (on) {
      const calm = setTimeout(() => (retries.current = 0), 30_000);
      return () => clearTimeout(calm);
    }
    if (!ear.lost || ear.state !== "off" || retries.current >= RETRIES) return;
    const t = setTimeout(() => (retries.current++, listen()), 1000);
    return () => clearTimeout(t);
  }, [ear.lost, ear.state, ears.again, listen, on, sample]);
  useEffect(() => {
    if (ears.app) takeKeys(on && keys);
  }, [ears.app, keys, on, takeKeys]);
  /** In the desktop app the card is there from the first moment, so the person knows that something is going on. */
  const fetching = ear.state === "starting" && ear.progress > 0 && ear.progress < 1;
  const preparing = ears.app && ear.state === "starting" && !ear.lost;
  const note =
    failed ||
    (ear.broken || (ear.lost && ear.state === "starting") ? BROKEN : "") ||
    ear.problem ||
    (preparing
      ? `${gettingReady(ear.progress)}${fetching ? ". The first time takes a few minutes, then it is kept." : ""}`
      : "") ||
    (ear.without === "here" ? "Your computer is doing the listening. Answers can take a few seconds longer." : "") ||
    (ear.without === "away" ? "Listening through your microphone. Put the call on speaker." : "") ||
    (used ? "Your live time is used up. Press End to see your remarks." : counting ? endsIn(left) : "");
  const listed = !!shown?.say && sayLines(shown.say).some((l) => l.bullet);
  useEffect(() => {
    show(
      // The card stays when the sound is lost, or there would be nothing to press.
      on || ear.lost || preparing
        ? {
            state: ear.state === "on" ? "on" : "paused",
            starting: preparing,
            broken: ear.broken || ear.lost,
            clock: clock(seconds),
            writing: writing !== null,
            asked: cut(shown?.question),
            basis: shown?.basis ? HELP_BASIS[shown.basis] : "",
            // An answer with bullets goes as a list too. An app from before it could draw them shows that one.
            points: listed
              ? plainSay(shown?.say ?? "")
                  .split("\n")
                  .map(cut)
              : [],
            code: (shown?.code?.text ?? "").slice(0, 8000),
            langs: shown?.code && !writing ? offered(shown.code) : [],
            turning: turning && turning.id === moments.at(-1)?.id ? turning.to : "",
            // The app from before the ring shows this one as it is, so it carries no marks.
            say: listed ? "" : cut(plainSay(shown?.say ?? "")),
            marked: cut(shown?.say),
            id: writing ? "" : (moments.at(-1)?.id ?? ""),
            note: cut(note),
            shots: see,
            hide,
            left: left === null ? null : Math.round(left),
            passTotal,
            lost: lostIt && !(ear.lost && ears.again && retries.current < RETRIES),
            about:
              failed || ear.problem || preparing || ear.without
                ? ""
                : ear.broken || ear.lost
                  ? "connection"
                  : used || counting
                    ? "time"
                    : "",
            speed,
            fields,
            field,
          }
        : null,
    );
  }, [
    passTotal,
    ear.broken,
    ear.lost,
    ear.state,
    ear.problem,
    ear.without,
    ears.again,
    failed,
    left,
    lostIt,
    used,
    counting,
    speed,
    fields,
    field,
    hide,
    listed,
    note,
    on,
    preparing,
    see,
    seconds,
    show,
    shown,
    writing,
    turning,
    moments,
  ]);
  // Once everything is allowed and heard, back to the call. The answers are on the card there.
  useEffect(() => {
    if (on && !sample) front();
  }, [front, on, sample]);
  const dock = {
    on,
    paused: ear.state === "paused",
    ending,
    shots: see,
    voice: sample ? { off: ear.quiet, toggle: () => ear.hushed(!ear.quiet) } : undefined,
    help: () => void help(true),
    shot: () => void shoot(),
    pause: () => ear.pause(ear.state === "on"),
  };
  const last = ear.lines.at(-1);
  // The made-up interviewer has just put an exercise on the screen.
  const exercise = sample && see && !shots.length && last?.text === SAMPLE_CALL[SAMPLE_EXERCISE]?.text;
  const starting = arriving || ear.state === "starting";
  const state = ending
    ? "Writing how it went"
    : starting
      ? gettingReady(ear.progress)
      : ear.state === "paused"
        ? "Paused"
        : !on
          ? "Not listening"
          : ear.broken
            ? "Reconnecting"
            : writing
              ? writing.say
                ? "Writing"
                : shots.some((s) => s.state === "reading")
                  ? "Reading your screenshot"
                  : "Working it out"
              : "Listening";
  const lost = shots.findLast((s) => s.state === "failed");
  const voicing = (
    <div className="cs-voice" data-big={!seen}>
      <Spiral busy={writing !== null || ending} still={!on && !starting && !ending} />
      <p className="mut" role="status">
        {state}
      </p>
    </div>
  );
  const words = (
    <>
      {ear.broken && (
        <div className="note warnn split" role="status">
          <p>{BROKEN}</p>
          <button type="button" className="btn" onClick={reconnect}>
            <RotateCw size={16} aria-hidden /> Reconnect
          </button>
        </div>
      )}
      {(failed || ear.problem) && (
        <div className="note warnn split" role="alert">
          <p>{failed || ear.problem}</p>
          {failed && lost && (
            <button type="button" className="btn" onClick={() => resend(lost.id)}>
              <RotateCw size={16} aria-hidden /> Try again
            </button>
          )}
        </div>
      )}
      {used && (
        <p className="note badn" role="alert">
          <span>
            Your live time is used up, so Recall stopped listening. Press End to see how it went, or{" "}
            <Link href="/plan" target="_blank">
              add another pass
            </Link>{" "}
            and listen again.
          </span>
        </p>
      )}
      {fetching && (
        <p className="note warnn" role="status">
          Your computer is getting its own listener, because online listening is not available just now. The first time
          downloads about 170 MB, which can take a few minutes. After that it is kept. Your call is not heard until it
          is ready.
        </p>
      )}
      {on && ear.without === "here" && (
        <p className="note warnn" role="status">
          Online listening is not available just now, so your computer listens to the other side. Answers can take a few
          seconds longer, and your own words are not in the remarks.
        </p>
      )}
      {on && ear.without && ear.without !== "here" && (
        <div className="note warnn split" role="status">
          <p>
            {ear.without === "silent"
              ? "Your call was shared without its sound, so Recall listens through the microphone. Put the call on speaker."
              : "The shared sound cannot be heard just now, so Recall listens through the microphone. Put the call on speaker."}
          </p>
          <button type="button" className="btn" onClick={() => void start("share")}>
            Share it again
          </button>
        </div>
      )}
    </>
  );
  return (
    <div className="cs">
      <header className="cs-bar">
        <h1>
          {call.title}
          {call.company && `, ${call.company}`}
        </h1>
        {counting && <Ending seconds={left} />}
        <p className="mut">
          <span className={`dot ${ear.state === "on" ? "on" : ""}`} aria-hidden /> {clock(seconds)}
          {on && left !== null && left > COUNTDOWN && <span className="cs-left">{sayTime(left)} left</span>}
        </p>
      </header>
      {float.at &&
        createPortal(
          <main className="floaty cs">
            {counting && <Ending seconds={left} />}
            {failed && (
              <p className="note warnn" role="alert">
                {failed}
              </p>
            )}
            {voicing}
            {answer}
            <Dock {...dock} voice={undefined} />
          </main>,
          float.at.document.body,
        )}
      <div className="cs-stage">
        {words}
        {voicing}
        {answer ??
          (on ? (
            <div className="cs-wait">
              <p>Your answer shows here when they ask something.</p>
              {ear.via === "mic" && (
                <p className="cs-tip">
                  Keep the call on speaker, close to this microphone.{" "}
                  {share && !ear.without && (
                    <button type="button" className="linkish" onClick={() => void start("share")}>
                      Share my call instead
                    </button>
                  )}
                </p>
              )}
            </div>
          ) : null)}
        {exercise && <p className="cs-tip">Press Screenshot, and Recall reads the exercise for you.</p>}
        {!on && !starting && !ending && (
          <div className="cs-again">
            <button type="button" className="btn primary" onClick={listenAgain}>
              <Radio size={18} aria-hidden />{" "}
              {ear.lost ? "Reconnect" : count || seconds ? "Carry on listening" : "Start listening"}
            </button>
            {share && !ears.app && (
              <button type="button" className="linkish" onClick={onSpeaker}>
                My call is on speaker
              </button>
            )}
          </div>
        )}
      </div>
      <div className="cs-foot">
        {on && typing && (
          <form
            className="cs-type"
            aria-label="Type a question"
            onSubmit={(e) => {
              e.preventDefault();
              if (!typed.trim()) return;
              ear.add({ who: "them", text: typed.trim() });
              setTyped("");
              setTyping(false);
              void help(true);
            }}
          >
            <input
              name="typed"
              aria-label="The question you missed"
              placeholder="Type the question you missed"
              value={typed}
              maxLength={500}
              autoComplete="off"
              autoFocus
              onKeyDown={(e) => e.key === "Escape" && setTyping(false)}
              onChange={(e) => setTyped(e.target.value)}
            />
            <button type="submit" className="btn primary" aria-label="Get the answer" disabled={!typed.trim()}>
              <SendHorizontal size={18} aria-hidden />
            </button>
          </form>
        )}
        <Dock
          {...dock}
          type={{ open: typing, toggle: () => setTyping(!typing) }}
          float={float.can && !ears.app ? { open: float.at !== null, toggle: () => void float.toggle() } : undefined}
          end={() => void end()}
        />
      </div>
      <PictureSheet open={sheet} close={() => setSheet(false)} chosen={(f) => void shoot(f)} />
    </div>
  );
}

type Shown = NonNullable<CallHelp["code"]>;
const offered = (code: Shown) => {
  const { near, more } = languagesFor(code);
  return [...near, ...more].map((name) => ({ name, on: name === code.language, near: near.includes(name) }));
};
const LIKED = "recall-code-language";
/** The language they last switched to, on this device. Only used when an exercise does not show its own. */
function likes() {
  try {
    return CodeLanguage.safeParse(localStorage.getItem(LIKED)).data;
  } catch {
    return undefined;
  }
}
function like(language: CodeLanguage) {
  try {
    localStorage.setItem(LIKED, language);
  } catch {
    // Then the exercise decides each time.
  }
}
type Languages = {
  /** Being written right now. */
  turning: string;
  busy: boolean;
  turn: (name: string) => void;
};
function LanguageSwitch({ code, turning, busy, turn }: Languages & { code: Shown }) {
  const [wide, setWide] = useState(false);
  const all = offered(code);
  if (all.length < 2) return null;
  return (
    <div className="langs" role="group" aria-label="Language of the code">
      {all
        .filter((l) => wide || l.near || l.on)
        .map((l) => (
          <button key={l.name} type="button" aria-pressed={l.on} disabled={busy} onClick={() => turn(l.name)}>
            {l.name === turning && <LoaderCircle size={15} className="spin" aria-hidden />}
            {l.name === turning ? `Writing ${l.name}` : l.name}
          </button>
        ))}
      <button type="button" className="more" aria-expanded={wide} onClick={() => setWide(!wide)}>
        {wide ? "Fewer" : "More"}
      </button>
    </div>
  );
}
const Code = ({
  code,
  copy,
  languages,
}: {
  code: Shown;
  copy?: (code: string) => void;
  languages?: Languages | undefined;
}) => (
  <div className="code arrive">
    {languages && <LanguageSwitch code={code} {...languages} />}
    <pre tabIndex={0} aria-label="Code">
      <code>{code.text}</code>
    </pre>
    <div>
      <span className="mut small">{!languages && code.language}</span>
      {copy && (
        <button type="button" className="btn" onClick={() => copy(code.text)}>
          <Copy size={16} aria-hidden /> Copy code
        </button>
      )}
    </div>
  </div>
);
/** One question and one answer. What to say is the largest thing on the screen, and its key words stand out. */
function Answer({
  help,
  writing,
  copy,
  languages,
  pages,
}: {
  help: Partial<CallHelp>;
  writing: boolean;
  copy: (what: string) => void;
  languages: Languages | undefined;
  pages: { at: number; of: number; go: (to: number) => void };
}) {
  const { say, code } = help;
  return (
    <section className="cs-answer" aria-label="Help" aria-busy={writing} aria-live="polite">
      <p className="cs-q wrap">{help.question || "Working out what was asked"}</p>
      {say ? (
        <div className="cs-say wrap" data-code={!!code}>
          <Said say={say} words={(text) => text.split(/(?<=\s)/).map((w, n) => <span key={n}>{w}</span>)} />
        </div>
      ) : help.points?.length ? (
        <ul className="bullets cs-q">
          {help.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        writing && (
          <div className="sk-lines cs-soon" aria-hidden>
            <i className="sk" />
            <i className="sk" />
            <i className="sk" />
          </div>
        )
      )}
      {code && <Code code={code} copy={copy} languages={languages} />}
      <div className="cs-end">
        {help.basis ? (
          <p className="cs-from" data-own={help.basis === "memory" || help.basis === "cv" || undefined}>
            {(help.basis === "memory" || help.basis === "cv") && <FileText size={16} aria-hidden />}
            <span>
              {HELP_BASIS[help.basis]}
              {help.item && `, ${help.item.title}`}
            </span>
          </p>
        ) : (
          <span />
        )}
        <div className="cs-pages">
          {pages.of > 1 && (
            <>
              <button
                type="button"
                aria-label="Earlier answer"
                title="Earlier answer"
                disabled={pages.at === 0}
                onClick={() => pages.go(pages.at - 1)}
              >
                <ChevronLeft size={20} aria-hidden />
              </button>
              <span className="mut">
                {pages.at + 1} of {pages.of}
              </span>
              <button
                type="button"
                aria-label="Later answer"
                title="Later answer"
                disabled={pages.at === pages.of - 1}
                onClick={() => pages.go(pages.at + 1)}
              >
                <ChevronRight size={20} aria-hidden />
              </button>
            </>
          )}
          {!writing && say && (
            <button
              type="button"
              aria-label="Copy the answer"
              title="Copy the answer"
              onClick={() => copy(plainSay(say))}
            >
              <Copy size={18} aria-hidden />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

const cut = (s: string | undefined) => (s ?? "").slice(0, 2000);
const never = () => () => undefined;
type PipWindow = Window & {
  documentPictureInPicture?: { requestWindow: (o: { width: number; height: number }) => Promise<Window> };
};
/**
 * A small window that stays above other apps, in browsers that have one. Nothing hides it: anyone who sees the whole
 * screen sees it too.
 */
function useFloat() {
  const [at, setAt] = useState<Window | null>(null);
  const can = useSyncExternalStore(
    never,
    () => "documentPictureInPicture" in window,
    () => false,
  );
  const open = useRef<Window | null>(null);
  const close = useCallback(() => {
    open.current?.close();
    open.current = null;
    setAt(null);
  }, []);
  useEffect(() => close, [close]);
  const toggle = async () => {
    if (open.current) return close();
    const w = await (window as PipWindow).documentPictureInPicture!.requestWindow({ width: 420, height: 560 });
    const from = document.documentElement;
    w.document.documentElement.className = from.className;
    w.document.documentElement.dataset.theme = from.dataset.theme;
    w.document.title = "Recall";
    document
      .querySelectorAll('link[rel="stylesheet"], style')
      .forEach((n) => w.document.head.append(w.document.importNode(n, true)));
    w.addEventListener("pagehide", () => {
      open.current = null;
      setAt(null);
    });
    open.current = w;
    setAt(w);
  };
  return { can, at, toggle, close };
}
