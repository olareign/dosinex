"use client";

import {
  type Call,
  type CallHelp,
  type CallMoment,
  HELP_BASIS,
  mayBeQuestion,
  type Picture,
  SAMPLE_CALL,
  SAMPLE_EXERCISE,
  sayTime,
} from "@dosinex/recall";
import { AppWindow, Copy, Mic, Monitor, Play, Radio, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { beatCall, endCall } from "@/lib/actions";
import { canHearTabs, forget, type Hear, useCallListener } from "@/lib/call";
import { type CallKey, useCallKeys, useKeysWanted } from "@/lib/keys";
import { helpLive } from "@/lib/live";
import { canSee, type Snap, snapFile, useScreen } from "@/lib/shot";
import type { HeardLine } from "@/lib/voices";
import { clock } from "@/lib/words";
import { CallChat, type Shot, VoiceCheck } from "./call-chat";
import { Dock, Keys, PictureSheet } from "./call-dock";
import { useFeedback } from "./feedback";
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

export function LiveCall({ first, voice, shots }: { first: Call; voice: boolean; shots: boolean }) {
  const [call, setCall] = useState(first);
  // The page may bring a newer version while the call is still ahead, such as a new time or a story just added.
  if (call.plannedFor && first.plannedFor) return <PlannedView call={first} started={setCall} />;
  return call.ended ? <Remarks call={call} /> : <OnCall call={call} voice={voice} see={shots} ended={setCall} />;
}

function OnCall({
  call,
  voice,
  see,
  ended,
}: {
  call: Call;
  voice: boolean;
  /** Screenshots are on offer. */
  see: boolean;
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
        { key: crypto.randomUUID(), asked, lines, ...(picture && { picture }) },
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
  const ear = useCallListener(call.id, hints, voice, see, onLine, screen.adopt);
  useEffect(() => {
    said.current = ear.lines;
  }, [ear.lines]);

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
            : await screen.snap(),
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
  /** Live time left on the pass, once the server has said so. */
  const [left, setLeft] = useState<number | null>(null);
  const heard = useRef(0);
  useEffect(() => {
    heard.current = ear.seconds;
  }, [ear.seconds]);
  const { stop } = ear;
  useEffect(() => {
    if (ear.state !== "on" || sample) return;
    // A lost beat is not a reason to stop: the next one says the whole time again.
    const t = setInterval(async () => {
      const r = await beatCall(call.id, heard.current).catch(() => null);
      if (!r?.ok) return;
      setLeft(r.data.secondsLeft);
      if (r.data.secondsLeft === 0) stop();
    }, BEAT);
    return () => clearInterval(t);
  }, [call.id, ear.state, sample, stop]);
  const end = async () => {
    if (!sample) {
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
        ended(c);
        // The remarks replace this screen, so start them from the top.
        window.scrollTo(0, 0);
      },
      (r) => setFailed(`${r.message} Your words are still here, so press End again.`),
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
  const now = <HelpCard help={shown} writing={writing !== null} listening={on} copy={(c) => void copy(c)} />;
  const [keys] = useKeysWanted();
  const press = (key: CallKey) => {
    if (key === "shot") void shoot();
    else if (key === "help") void help(true);
    else if (key === "pause") ear.pause(ear.state === "on");
    else if (key === "float") void (float.can && float.toggle());
    else if (shown?.points) void copy(shown.code?.text ?? [...shown.points, shown.say].filter(Boolean).join("\n"));
  };
  useCallKeys(on && keys, float.at, press);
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
          </p>
        </div>
      </div>
      {float.at &&
        createPortal(
          <main className="floaty">
            {last && (
              <p className="lastsaid wrap">
                <b>{last.who === "me" ? "You" : last.who === "them" ? other : "Heard"}</b> {last.text}
              </p>
            )}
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
          {left !== null && left <= 600 && (
            <p className="note warnn" role="status">
              {left > 0 ? (
                `${sayTime(left)} of live time left on your pass.`
              ) : (
                <span>
                  Your live time is used up, so Recall stopped listening. Press End to see your remarks, or{" "}
                  <Link href="/plan" target="_blank">
                    add another pass
                  </Link>{" "}
                  and listen again.
                </span>
              )}
            </p>
          )}
          {ear.checking ? (
            <VoiceCheck again={ear.checking === "again"} skip={ear.checked} />
          ) : on || shown ? (
            now
          ) : (
            <Ways see={see} voice={voice} sample={sample} busy={ear.state === "starting"} start={ear.start} />
          )}
          {shown && !on && !ending && (
            <Ways see={see} voice={voice} sample={sample} busy={ear.state === "starting"} start={ear.start} again />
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
                      <Points help={m} />
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {on && float.can && !float.at && (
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
          float={float.can ? { open: float.at !== null, toggle: () => void float.toggle() } : undefined}
          end={() => void end()}
        />
      )}
      <PictureSheet open={sheet} close={() => setSheet(false)} chosen={(f) => void shoot(f)} />
    </div>
  );
}

const Points = ({ help }: { help: Partial<CallHelp> }) => (
  <div className="stack tight" style={{ paddingTop: 10 }}>
    <ul className="bullets">
      {help.points?.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
    {help.code && <Code code={help.code} />}
    {help.say && <p className="mut wrap">{help.say}</p>}
  </div>
);

const Code = ({ code, copy }: { code: NonNullable<CallHelp["code"]>; copy?: (code: string) => void }) => (
  <div className="code arrive">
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
const CHIP = { memory: "okc", none: "warnc", screen: "seenc" } as const;

/** What to glance at: large words first, then one way to say it. */
function HelpCard({
  help,
  writing,
  listening,
  copy,
}: {
  help: Partial<CallHelp> | undefined;
  writing: boolean;
  listening: boolean;
  copy: (what: string) => void;
}) {
  if (!help)
    return (
      <section className="card nowcard empty" aria-label="Help">
        <Radio size={30} aria-hidden className="mut" />
        <h2>{listening ? "Listening for a question" : "Ready when you are"}</h2>
        <p className="mut">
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
      {help.code && <Code code={help.code} copy={copy} />}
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

const never = () => () => undefined;
function Ways({
  voice,
  sample,
  busy,
  start,
  again,
  see,
}: {
  see: boolean;
  voice: boolean;
  sample: boolean;
  busy: boolean;
  start: (hear: Hear) => Promise<void>;
  again?: boolean;
}) {
  const tabs = useSyncExternalStore(never, canHearTabs, () => false);
  if (sample)
    return (
      <section className="card stack" aria-labelledby="ways">
        <h2 id="ways">{again ? "Carry on with the sample" : "Try it with a made-up interviewer"}</h2>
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
  const tab = tabs && voice;
  return (
    <section className="card stack" aria-labelledby="ways">
      <h2 id="ways">{again ? "Listen again" : "How will Recall hear the call?"}</h2>
      <div className="ways">
        {tabs && (
          <div className="way1">
            <AppWindow size={24} aria-hidden />
            <h3>The call is in a browser tab</h3>
            <p className="mut">
              {voice
                ? "Works with headphones. Pick the tab with your call and switch on “Also share tab audio”."
                : "Not available right now. Use the microphone instead."}
            </p>
            <button
              type="button"
              className={`btn ${tab ? "primary" : ""}`}
              disabled={!tab || busy}
              onClick={() => void start("tab")}
            >
              Choose the tab
            </button>
          </div>
        )}
        {tab && (
          <div className="way1">
            <Monitor size={24} aria-hidden />
            <h3>The call is in an app on this computer</h3>
            <p className="mut">
              Zoom, Teams or any other app, with headphones too. Pick “Entire screen” and switch on “Also share system
              audio”.{" "}
              {see ? "Recall looks at the screen only when you press Screenshot." : "Recall uses only the sound."}
            </p>
            <button type="button" className="btn" disabled={busy} onClick={() => void start("computer")}>
              Choose the screen
            </button>
          </div>
        )}
        <div className="way1">
          <Mic size={24} aria-hidden />
          <h3>The call is on speaker</h3>
          <p className="mut">
            On this device or a phone beside it. Turn the sound up and leave headphones off, so both voices are heard.
          </p>
          <button
            type="button"
            className={`btn ${tab ? "" : "primary"}`}
            disabled={busy}
            onClick={() => void start("mic")}
          >
            {busy && <Spinner />} Use the microphone
          </button>
        </div>
      </div>
      <p className="mut small">
        {voice
          ? "The sound goes to ElevenLabs, the service that turns it into words. Recall does not keep the sound."
          : "The sound is turned into words on this device. The first time downloads about 170 MB, so use Wi-Fi if you can."}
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
