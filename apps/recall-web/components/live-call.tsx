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
  SAMPLE_CALL,
  SAMPLE_EXERCISE,
  sayTime,
  showIn,
} from "@dosinex/recall";
import type { CardPress } from "@dosinex/recall/extension";
import { AppWindow, Copy, Headphones, LoaderCircle, Mic, Play, Radio, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { beatCall, endCall, recode } from "@/lib/actions";
import { canShare, forget, type Hear, rememberSpeaker, useCallListener, wasOnSpeaker } from "@/lib/call";
import { desktopApp, useEars } from "@/lib/ears";
import { type CallKey, useCallKeys, useKeysWanted } from "@/lib/keys";
import { helpLive } from "@/lib/live";
import { justOpened, wasJustOpened } from "@/lib/opened";
import { canSee, type Snap, snapFile, useScreen } from "@/lib/shot";
import type { HeardLine } from "@/lib/voices";
import { clock } from "@/lib/words";
import { CallChat, type Shot } from "./call-chat";
import { Dock, Keys, PictureSheet } from "./call-dock";
import { WHERE_SOUND_GOES } from "./call-setup";
import { useFeedback } from "./feedback";
import { COUNTDOWN, Ending, endsIn } from "./hours";
import { PlannedView } from "./planned";
import { Remarks } from "./remarks";
import { Spinner, useJob } from "./ui";

/** Listening already waits until they have finished. This only joins lines that arrive together. */
const SETTLE = 300;
const BEAT = 30_000;

/** The exercise in the made-up call. */
const EXERCISE = "/opening/exercise.jpg";
/** A person who closes the browser's own question about sharing has not run into a problem. */
const refused = (err: unknown) =>
  err instanceof Error && ["NotAllowedError", "AbortError", "InvalidStateError"].includes(err.name);

export function LiveCall({
  first,
  voice,
  shots,
  desktop,
  hide,
}: {
  first: Call;
  voice: boolean;
  shots: boolean;
  /** The desktop app may take part. */
  desktop: boolean;
  /** It may keep its card out of a shared screen. */
  hide: boolean;
}) {
  const [call, setCall] = useState(first);
  // The page may bring a newer version while the call is still ahead, such as a new time or a story just added.
  if (call.plannedFor && first.plannedFor)
    return (
      <PlannedView
        call={first}
        voice={voice}
        started={(c) => {
          justOpened(c.id);
          setCall(c);
        }}
      />
    );
  return call.ended ? (
    <Remarks call={call} />
  ) : (
    <OnCall call={call} voice={voice} see={shots} desktop={desktop} hide={hide} ended={setCall} />
  );
}

function OnCall({
  call,
  voice,
  see,
  desktop,
  hide,
  ended,
}: {
  call: Call;
  voice: boolean;
  /** Screenshots are on offer. */
  see: boolean;
  desktop: boolean;
  hide: boolean;
  ended: (c: Call) => void;
}) {
  const { sample } = call;
  const router = useRouter();
  const { confirm, toast } = useFeedback();
  const [moments, setMoments] = useState<CallMoment[]>(call.moments);
  /** Help that is being written right now. */
  const [writing, setWriting] = useState<Partial<CallHelp> | null>(null);
  const [failed, setFailed] = useState("");
  const [typed, setTyped] = useState("");
  const { busy: ending, run } = useJob();
  const going = useRef(false);
  const again = useRef<{ asked: boolean } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const said = useRef<HeardLine[]>([]);
  const helpRef = useRef<(asked: boolean) => void>(() => undefined);
  const [shots, setShots] = useState<Shot[]>([]);
  /** Screenshots waiting to be sent, or to be sent again. They live only here. */
  const pictures = useRef(new Map<string, Picture>());
  const queue = useRef<string[]>([]);
  /** The answer whose code is being turned into another language. */
  const [turning, setTurning] = useState<{ id: string; to: string } | null>(null);
  const [helped, setHelped] = useState<ReadonlySet<number>>(new Set());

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
      const lines = said.current.slice(-10).map(({ who, text }) => ({ who, text }));
      if (!lines.length && !picture) return;
      const about = said.current.findLast((l) => l.who !== "me")?.id;
      const mark = (state: Shot["state"]) => setShots((all) => all.map((s) => (s.id === shot ? { ...s, state } : s)));
      going.current = true;
      setFailed("");
      if (asked || picture) setWriting({});
      if (picture) mark("reading");
      const r = await helpLive(
        call.id,
        { key: crypto.randomUUID(), asked, lines, ...(picture && { picture, prefer: likes() }) },
        (part) => setWriting(part),
      );
      going.current = false;
      setWriting(null);
      if (r.ok) {
        const made = r.data;
        if (made) setMoments((m) => [...m, made]);
        if (picture) {
          pictures.current.delete(shot!);
          mark("ready");
        } else if (made && about !== undefined) setHelped((h) => new Set(h).add(about));
        else if (asked) setFailed("Nothing was asked yet. Press it again after a question.");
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
  }>(null);
  const ears = useEars(desktop, {
    press: (p, sure) => pressed.current?.press(p, sure),
    start: () => pressed.current?.start(),
    language: (name) => pressed.current?.language(name),
  });
  const ear = useCallListener(call.id, hints, voice, see, onLine, screen.adopt);
  useEffect(() => {
    said.current = ear.lines;
  }, [ear.lines]);

  const { start } = ear;
  /** The desktop app hears every app on the computer. */
  const app = voice && !sample && ears.app;
  const share = useSyncExternalStore(never, canShare, () => false) && voice && !sample;
  useEffect(() => {
    // Nothing to choose: a phone only has its microphone, and a call on speaker is most likely on speaker again.
    // Without the online listener the first call is a large download, which is never started unasked.
    const t = setTimeout(() => {
      if (wasJustOpened(call.id) && voice && !sample && !desktopApp() && (!canShare() || wasOnSpeaker()))
        void start("mic");
    });
    return () => clearTimeout(t);
  }, [call.id, sample, start, voice]);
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
    setShots((all) => [
      ...all,
      { id, thumb: snap.thumb, after: said.current.at(-1)?.id ?? 0, at: seconds, state: "reading" },
    ]);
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
  useEffect(() => {
    if (ear.state !== "on" || sample) return;
    // A lost beat is not a reason to stop: the next one says the whole time again.
    const beat = async () => {
      const at = heard.current;
      const r = await beatCall(call.id, at).catch(() => null);
      if (!r?.ok) return;
      const { secondsLeft } = r.data;
      setTold(secondsLeft === null ? null : { left: secondsLeft, at });
      if (secondsLeft === 0) stop();
    };
    // Straight away, so the time left shows from the start, and again the moment it runs out.
    void beat();
    const t = setInterval(() => void beat(), BEAT);
    return () => clearInterval(t);
  }, [call.id, ear.state, sample, stop, used]);
  const counting = on && left !== null && left > 0 && left <= COUNTDOWN;
  const end = async (sure = false) => {
    if (!sample && !sure) {
      const yes = await confirm({
        title: "End this call?",
        body: "Recall stops listening and writes your remarks: what went well and what to work on.",
        yes: "End and see remarks",
      });
      if (!yes) return;
    }
    ear.stop();
    screen.close();
    float.close();
    run(
      () => endCall(call.id, { seconds: ear.seconds, lines: ear.lines.slice(-3000) }),
      (c) => {
        forget(call.id);
        ears.tell("ended");
        ended(c);
        // The remarks replace this screen, so start them from the top.
        window.scrollTo(0, 0);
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
    // On a phone the start button is far down. Help appears at the top.
    window.scrollTo(0, 0);
    // Leaving by accident would stop the listening.
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [on]);

  const shown = writing ?? moments.at(-1);
  const earlier = writing ? moments : moments.slice(0, -1);
  const copy = async (what: string) => {
    // Only the window in front may use the clipboard.
    const from = float.at?.document.hasFocus() ? float.at : window;
    await from.navigator.clipboard.writeText(what).then(
      () => toast("Copied"),
      () => toast("It could not be copied. Select it and copy it yourself.", true),
    );
  };
  const tongues = (m: CallMoment | undefined) =>
    m && {
      turning: turning?.id === m.id ? turning.to : "",
      busy: turning !== null,
      turn: (name: string) => void turn(m, name),
    };
  const now = (
    <HelpCard
      help={shown}
      writing={writing !== null}
      listening={on}
      speaker={ear.via === "mic"}
      copy={(c) => void copy(c)}
      languages={writing ? undefined : tongues(moments.at(-1))}
    />
  );
  const [keys] = useKeysWanted();
  const press = (key: CallKey) => {
    if (key === "shot") void shoot();
    else if (key === "help") void help(true);
    else if (key === "pause") ear.pause(ear.state === "on");
    else if (key === "float") void (float.can && !ears.app && float.toggle());
    else if (shown?.points) void copy(shown.code?.text ?? [...shown.points, shown.say].filter(Boolean).join("\n"));
  };
  useCallKeys(on && keys, float.at, press);
  useEffect(() => {
    pressed.current = {
      press: (p, sure) => {
        if (p === "shot") void shoot();
        else if (p === "help") void help(true);
        else if (p === "pause") ear.pause(ear.state === "on");
        else void end(sure);
      },
      start: () => (share ? void start("share") : onSpeaker()),
      language: (name) => {
        const m = moments.at(-1);
        if (m) void turn(m, name);
      },
    };
  });
  const { show, front, keys: takeKeys, tell } = ears;
  const lostIt = ear.state === "off" && ear.problem !== "";
  useEffect(() => {
    if (ears.app && !sample) tell(lostIt ? "stuck" : "ready");
  }, [ears.app, lostIt, sample, tell]);
  useEffect(() => {
    if (ears.app) takeKeys(on && keys);
  }, [ears.app, keys, on, takeKeys]);
  const note =
    failed ||
    ear.problem ||
    (used ? "Your live time is used up. Press End to see your remarks." : counting ? endsIn(left) : "");
  useEffect(() => {
    show(
      on
        ? {
            state: ear.state === "paused" ? "paused" : "on",
            clock: clock(seconds),
            writing: writing !== null,
            asked: cut(shown?.question),
            basis: shown?.basis ? HELP_BASIS[shown.basis] : "",
            points: (shown?.points ?? []).slice(0, 12).map(cut),
            code: (shown?.code?.text ?? "").slice(0, 8000),
            langs: shown?.code && !writing ? offered(shown.code) : [],
            turning: turning && turning.id === moments.at(-1)?.id ? turning.to : "",
            say: cut(shown?.say),
            note: cut(note),
            shots: see,
            hide,
          }
        : null,
    );
  }, [ear.state, hide, note, on, see, seconds, show, shown, writing, turning, moments]);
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
  const other = sample || call.kind === "interview" ? "Interviewer" : "Other side";
  const last = ear.lines.at(-1);
  // The made-up interviewer has just put an exercise on the screen.
  const exercise = sample && see && !shots.length && last?.text === SAMPLE_CALL[SAMPLE_EXERCISE]?.text;
  return (
    <div className="stack">
      <div className="callbar">
        <div className="cb-t">
          <h1 className="wrap">{call.title}</h1>
          <p className="mut small" role="status">
            <span className={`dot ${ear.state === "on" ? "on" : ""}`} aria-hidden />{" "}
            {ear.state === "starting"
              ? ear.progress > 0 && ear.progress < 1
                ? `Getting the listener ready, ${Math.round(ear.progress * 100)}%`
                : "Starting to listen"
              : ear.state === "on"
                ? `Listening, ${clock(ear.seconds)}`
                : ear.state === "paused"
                  ? `Paused, ${clock(ear.seconds)}`
                  : "Not listening"}
            {on && left !== null && left > COUNTDOWN && `. ${sayTime(left)} left`}
          </p>
        </div>
        {counting && <Ending seconds={left} />}
      </div>
      {float.at &&
        createPortal(
          <main className="floaty">
            {counting && <Ending seconds={left} />}
            {failed && (
              <p className="note warnn" role="alert">
                {failed}
              </p>
            )}
            {now}
            <Dock {...dock} voice={undefined} />
          </main>,
          float.at.document.body,
        )}
      <div className="oncall">
        <div className="stack">
          {/* In this column, so a message never pushes the chat down behind the buttons. */}
          {(failed || ear.problem) && (
            <p className="note warnn" role="alert">
              {failed || ear.problem}
            </p>
          )}
          {used && (
            <p className="note badn" role="alert">
              <span>
                Your live time is used up, so Recall stopped listening. Press End to see your remarks, or{" "}
                <Link href="/plan" target="_blank">
                  add another pass
                </Link>{" "}
                and listen again.
              </span>
            </p>
          )}
          {on && ear.without && (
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
          {(on || shown) && now}
          {!on && !ending && (
            <Ready
              cv={call.cv?.name}
              see={see}
              voice={voice}
              sample={sample}
              share={share}
              app={app}
              tagged={hide && ears.tags}
              busy={ear.state === "starting"}
              again={!!shown}
              start={start}
              onSpeaker={onSpeaker}
            />
          )}
          {on && ear.via === "mic" && (
            <details className="card tips">
              <summary>Not hearing the call?</summary>
              <p className="mut">
                Keep headphones off, turn the sound up and stay close, so both voices reach this microphone. You can
                also type a question in the chat.
              </p>
              {share && !ear.without && (
                <button type="button" className="btn" onClick={() => void start("share")}>
                  Share my call instead
                </button>
              )}
            </details>
          )}
          {earlier.length > 0 && (
            <section className="card" aria-labelledby="earlier">
              <h2 id="earlier" style={{ marginBottom: 12 }}>
                Earlier on this call
              </h2>
              <ul className="rows">
                {[...earlier].reverse().map((m) => (
                  <li key={m.id}>
                    <details>
                      <summary className="wrap">{m.question}</summary>
                      <Points help={m} languages={tongues(m)} />
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {on && float.can && !ears.app && !float.at && (
            <section className="card floathint">
              <AppWindow size={22} aria-hidden />
              <div>
                <h2>Keep Recall over your other apps</h2>
                <p className="mut">
                  A small window with your help and these controls stays on top of the call. If you share your whole
                  screen, others can see it.
                </p>
              </div>
              <button type="button" className="btn" onClick={() => void float.toggle()}>
                Float over other apps
              </button>
            </section>
          )}
          {on && see && !sample && canSee() && (
            <p className="mut small looks">
              {screen.what
                ? `Screenshots show ${screen.what}. Only when you press it, and the picture is not kept.`
                : "The first screenshot asks which tab, window or screen to look at. After that, one press is enough."}{" "}
              {screen.what && (
                <button type="button" onClick={() => void screen.choose().catch(() => undefined)}>
                  Look at another one
                </button>
              )}
            </p>
          )}
          {on && <Keys />}
        </div>
        <aside className="card chat" aria-label="What was said">
          <CallChat
            lines={ear.lines}
            now={ear.now}
            shots={shots}
            helped={helped}
            other={other}
            apart={ear.apart}
            listening={ear.state === "on"}
            hint={exercise ? "Press Screenshot, and Recall reads the exercise for you" : undefined}
            onSwap={ear.swap}
            onSay={ear.say}
            onAgain={resend}
          />
          {on && (
            <form
              className="compose"
              onSubmit={(e) => {
                e.preventDefault();
                if (!typed.trim()) return;
                ear.add({ who: "them", text: typed.trim() });
                setTyped("");
                void help(true);
              }}
            >
              <label htmlFor="typed">Missed something? Type the question</label>
              <span>
                <input
                  id="typed"
                  name="typed"
                  placeholder="How do you handle a tight deadline?"
                  value={typed}
                  maxLength={500}
                  autoComplete="off"
                  onChange={(e) => setTyped(e.target.value)}
                />
                <button type="submit" aria-label="Get help with it" title="Get help with it" disabled={!typed.trim()}>
                  <SendHorizontal size={19} aria-hidden />
                </button>
              </span>
            </form>
          )}
          <p className="mut small kept">Used for your help and remarks. Not kept after the call.</p>
        </aside>
      </div>
      {(on || ear.lines.length > 0) && (
        <Dock
          {...dock}
          float={float.can && !ears.app ? { open: float.at !== null, toggle: () => void float.toggle() } : undefined}
          end={() => void end()}
        />
      )}
      <PictureSheet open={sheet} close={() => setSheet(false)} chosen={(f) => void shoot(f)} />
    </div>
  );
}

const Points = ({ help, languages }: { help: Partial<CallHelp>; languages?: Languages }) => (
  <div className="stack tight" style={{ paddingTop: 10 }}>
    <ul className="bullets">
      {help.points?.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
    {help.code && <Code code={help.code} languages={languages} />}
    {help.say && <p className="mut wrap">{help.say}</p>}
  </div>
);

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
      <span className="mut small">{code.language}</span>
      {copy && (
        <button type="button" className="btn" onClick={() => copy(code.text)}>
          <Copy size={16} aria-hidden /> Copy code
        </button>
      )}
    </div>
  </div>
);
const CHIP = { memory: "okc", none: "warnc", screen: "seenc", cv: "okc" } as const;

/** What to glance at: large words first, then one way to say it. */
function HelpCard({
  help,
  writing,
  listening,
  speaker,
  copy,
  languages,
}: {
  help: Partial<CallHelp> | undefined;
  writing: boolean;
  listening: boolean;
  /** One microphone hears everyone. */
  speaker: boolean;
  copy: (what: string) => void;
  languages: Languages | undefined;
}) {
  if (!help)
    return (
      <section className="card nowcard empty" aria-label="Help">
        <Radio size={30} aria-hidden className="mut" />
        <h2>{listening ? "Listening for a question" : "Ready when you are"}</h2>
        <p className="mut">
          {listening && speaker && "Keep the call on speaker, so both voices are heard. "}
          When someone asks you something, reminders from your own memory show here. You choose what to say.
        </p>
      </section>
    );
  const soon = (n: number) => (
    <div className="sk-lines" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className="sk" />
      ))}
    </div>
  );
  return (
    <section className="card nowcard" aria-label="Help" aria-busy={writing} aria-live="polite">
      <p className="asked wrap">{help.question || "Working out what was asked"}</p>
      {help.basis && (
        <p>
          <span className={`chip ${CHIP[help.basis]}`}>{HELP_BASIS[help.basis]}</span>
          {help.item && <span className="mut small"> {help.item.title}</span>}
        </p>
      )}
      {help.points ? (
        <ul className={`glance ${help.basis === "none" ? "long" : help.basis === "screen" ? "numbered" : ""}`}>
          {help.points.map((p) => (
            <li key={p} className="arrive">
              {p}
            </li>
          ))}
        </ul>
      ) : (
        soon(3)
      )}
      {help.code && <Code code={help.code} copy={copy} languages={languages} />}
      {help.say ? (
        <div className="better arrive">
          <p className="mut small">{help.code ? "One way to explain it" : "One way to say it"}</p>
          <p className="wrap">{help.say}</p>
        </div>
      ) : (
        writing && help.say === undefined && soon(2)
      )}
    </section>
  );
}

const cut = (s: string | undefined) => (s ?? "").slice(0, 2000);
const never = () => () => undefined;
/** One press to start. How to listen is worked out from the device, not asked. */
function Ready({
  voice,
  sample,
  share,
  app,
  busy,
  start,
  onSpeaker,
  again,
  see,
  cv,
  tagged,
}: {
  /** The name of the CV the answers follow. */
  cv: string | undefined;
  /** People the screen is shared with see a tag that says Recall is on. */
  tagged: boolean;
  see: boolean;
  voice: boolean;
  sample: boolean;
  /** The call can be shared from this browser. */
  share: boolean;
  /** The desktop app hears the whole computer. */
  app: boolean;
  busy: boolean;
  start: (hear: Hear) => Promise<void>;
  onSpeaker: () => void;
  again: boolean;
}) {
  if (sample)
    return (
      <section className="card stack" aria-labelledby="ready">
        <h2 id="ready">{again ? "Carry on with the sample" : "Try it with a made-up interviewer"}</h2>
        <p className="mut">
          The interviewer speaks out loud, so turn your sound on. Your answers are made up too, and nothing is listened
          to. The help comes from your own memory.
        </p>
        <div>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void start("sample")}>
            <Play size={17} aria-hidden /> {again ? "Play it again" : "Play the sample call"}
          </button>
        </div>
      </section>
    );
  return (
    <section className="card readycard" aria-labelledby="ready">
      <span className="face me" aria-hidden>
        {share ? <Headphones size={26} /> : <Mic size={26} />}
      </span>
      <h2 id="ready">{busy ? "Starting to listen" : again ? "Carry on listening" : "Ready for your call"}</h2>
      <p className="mut">
        {app
          ? `Recall hears your call in any app, and you through your microphone. The answers show on a card above your call. If you share your whole screen, others see ${tagged ? "a small “AI notes on” tag, and the card tells you whether they can see it too" : "the card too"}.`
          : share
            ? "When your browser asks, pick the tab with your call and keep its sound on. For Zoom, Teams or another app, pick your whole screen."
            : "Keep the call on speaker, so both voices are heard."}
      </p>
      {cv && (
        <p className="wrap">
          Answers follow your CV <strong>{cv}</strong>.
        </p>
      )}
      <button
        type="button"
        className="btn primary"
        disabled={busy}
        onClick={() => (share ? void start("share") : onSpeaker())}
      >
        {busy ? <Spinner /> : <Radio size={18} aria-hidden />} Start listening
      </button>
      {share && !app && (
        <button type="button" className="linkish" disabled={busy} onClick={onSpeaker}>
          My call is on speaker
        </button>
      )}
      <p className="mut small">
        {voice
          ? WHERE_SOUND_GOES
          : "The sound is turned into words on this device. The first time downloads about 170 MB, so use Wi-Fi if you can."}
        {share && see && " It looks at your screen only when you press Screenshot."}
      </p>
    </section>
  );
}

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
