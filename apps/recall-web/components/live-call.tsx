"use client";

import {
  BASIS_LABEL,
  type Call,
  type CallHelp,
  type CallLine,
  type CallMoment,
  mayBeQuestion,
  sayTime,
  type Speaker,
} from "@dosinex/recall";
import {
  AppWindow,
  CircleHelp,
  Mic,
  Monitor,
  Pause,
  Play,
  Radio,
  SendHorizontal,
  Square,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { beatCall, endCall } from "@/lib/actions";
import { canHearTabs, forget, type Hear, useCallListener } from "@/lib/call";
import { helpLive } from "@/lib/live";
import { clock } from "@/lib/words";
import { useFeedback } from "./feedback";
import { PlannedView } from "./planned";
import { Remarks } from "./remarks";
import { Spinner, useJob } from "./ui";

const saidBy = (interview: boolean): Record<Speaker, string> => ({
  them: interview ? "Interviewer" : "Other side",
  me: "You",
  room: "Heard in the room",
});
/** Listening already waits until they have finished. This only joins lines that arrive together. */
const SETTLE = 300;
const BEAT = 30_000;

export function LiveCall({ first, voice }: { first: Call; voice: boolean }) {
  const [call, setCall] = useState(first);
  // The page may bring a newer version while the call is still ahead, such as a new time or a story just added.
  if (call.plannedFor && first.plannedFor) return <PlannedView call={first} started={setCall} />;
  return call.ended ? <Remarks call={call} /> : <OnCall call={call} voice={voice} ended={setCall} />;
}

function OnCall({ call, voice, ended }: { call: Call; voice: boolean; ended: (c: Call) => void }) {
  const { sample } = call;
  const router = useRouter();
  const { confirm } = useFeedback();
  const [moments, setMoments] = useState<CallMoment[]>(call.moments);
  /** Help that is being written right now. */
  const [writing, setWriting] = useState<Partial<CallHelp> | null>(null);
  const [failed, setFailed] = useState("");
  const [typed, setTyped] = useState("");
  const { busy: ending, run } = useJob();
  const going = useRef(false);
  const again = useRef<{ asked: boolean } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const said = useRef<CallLine[]>([]);
  const helpRef = useRef<(asked: boolean) => void>(() => undefined);

  const help = useCallback(
    async (asked: boolean) => {
      clearTimeout(settle.current);
      const lines = said.current.slice(-10);
      if (!lines.length) return;
      // One at a time. A question asked meanwhile is next.
      if (going.current) {
        again.current = { asked: asked || !!again.current?.asked };
        return;
      }
      going.current = true;
      setFailed("");
      if (asked) setWriting({});
      const r = await helpLive(call.id, { key: crypto.randomUUID(), asked, lines }, (part) => setWriting(part));
      going.current = false;
      setWriting(null);
      if (r.ok) {
        const made = r.data;
        if (made) setMoments((m) => [...m, made]);
        else if (asked) setFailed("Nothing was asked yet. Press it again after a question.");
      } else if (r.code === "SIGN_IN") return router.push("/sign-in?ended=1");
      else setFailed(r.message);
      const next = again.current;
      again.current = null;
      if (next) helpRef.current(next.asked);
    },
    [call.id, router],
  );
  useEffect(() => {
    helpRef.current = (asked) => void help(asked);
  }, [help]);
  useEffect(() => () => clearTimeout(settle.current), []);

  const [hints] = useState(call.hints);
  const asking = useRef(false);
  const onLine = useCallback((line: CallLine, all: CallLine[]) => {
    said.current = all;
    if (line.who === "me") return;
    asking.current ||= mayBeQuestion(line.text);
    if (!asking.current) return;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      asking.current = false;
      helpRef.current(false);
    }, SETTLE);
  }, []);
  const ear = useCallListener(call.id, hints, voice, onLine);
  useEffect(() => {
    said.current = ear.lines;
  }, [ear.lines]);

  const on = ear.state === "on" || ear.state === "paused";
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
  const now = <HelpCard help={shown} writing={writing !== null} listening={on} />;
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
        <div className="btns">
          {on && (
            <button type="button" className="btn primary" onClick={() => void help(true)}>
              <CircleHelp size={18} aria-hidden /> Help me now
            </button>
          )}
          {on && (
            <button type="button" className="btn" onClick={() => ear.pause(ear.state === "on")}>
              {ear.state === "on" ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
              {ear.state === "on" ? "Pause" : "Carry on"}
            </button>
          )}
          {on && sample && (
            <button
              type="button"
              className="btn icon"
              aria-pressed={ear.quiet}
              aria-label="Turn the interviewer’s voice off"
              title={ear.quiet ? "Turn the voice on" : "Turn the voice off"}
              onClick={() => ear.hushed(!ear.quiet)}
            >
              {ear.quiet ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
            </button>
          )}
          {on && float.can && (
            <button type="button" className="btn" aria-pressed={float.at !== null} onClick={() => void float.toggle()}>
              <AppWindow size={17} aria-hidden /> {float.at ? "Close small window" : "Small window"}
            </button>
          )}
          {(on || ear.lines.length > 0) && (
            <button type="button" className="btn endb" disabled={ending} onClick={() => void end()}>
              {ending ? <Spinner /> : <Square size={15} aria-hidden />} {ending ? "Writing your remarks" : "End"}
            </button>
          )}
        </div>
      </div>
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
      {float.at &&
        createPortal(
          <main className="floaty">
            {now}
            <button type="button" className="btn primary" onClick={() => void help(true)}>
              <CircleHelp size={18} aria-hidden /> Help me now
            </button>
          </main>,
          float.at.document.body,
        )}
      <div className="oncall">
        <div className="stack">
          {on || shown ? now : <Ways voice={voice} sample={sample} busy={ear.state === "starting"} start={ear.start} />}
          {shown && !on && !ending && (
            <Ways voice={voice} sample={sample} busy={ear.state === "starting"} start={ear.start} again />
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
        </div>
        <aside className="card chat" aria-label="What was said">
          <header>
            <h2>What was said</h2>
            <p className="mut small">Used for your help and remarks. Not kept after the call.</p>
          </header>
          <Talk lines={ear.lines} now={ear.now} names={saidBy(sample || call.kind === "interview")} />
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
        </aside>
      </div>
    </div>
  );
}

type Turn = { who: Speaker; said: { text: string; live: boolean }[] };
/** The call as a conversation: one group of bubbles for each time someone speaks. */
function Talk({
  lines,
  now,
  names,
}: {
  lines: CallLine[];
  now: Partial<Record<Speaker, string>>;
  names: Record<Speaker, string>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const live = (["them", "room", "me"] as const)
    .filter((w) => now[w])
    .map((who) => ({ who, text: now[who]!, live: true }));
  const all = [...lines.slice(-40).map((l) => ({ ...l, live: false })), ...live];
  const turns: Turn[] = [];
  for (const { who, ...said } of all) {
    const last = turns.at(-1);
    if (last?.who === who) last.said.push(said);
    else turns.push({ who, said: [said] });
  }
  const size = all.reduce((n, l) => n + l.text.length, 0);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [size]);
  return (
    <div className="chatlog" ref={box} role="log" aria-label="What was said" tabIndex={0}>
      {turns.length ? (
        turns.map((t, i) => (
          <div key={i} className={`turn ${t.who}`}>
            <span className={`face ${t.said.at(-1)!.live ? "talking" : ""}`} aria-hidden>
              {t.who === "me" ? <Mic size={16} /> : t.who === "them" ? <UserRound size={17} /> : <Radio size={16} />}
            </span>
            <div>
              <p className="name">{names[t.who]}</p>
              {t.said.map((s, k) => (
                <p key={k} className={`bubble wrap ${s.live ? "live" : ""}`}>
                  {s.text}
                </p>
              ))}
            </div>
          </div>
        ))
      ) : (
        <p className="mut nothing">The words show up here as people talk.</p>
      )}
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
    {help.say && <p className="mut wrap">{help.say}</p>}
  </div>
);

/** What to glance at: large words first, then one way to say it. */
function HelpCard({
  help,
  writing,
  listening,
}: {
  help: Partial<CallHelp> | undefined;
  writing: boolean;
  listening: boolean;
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
          <span className={`chip ${help.basis === "memory" ? "okc" : "warnc"}`}>{BASIS_LABEL[help.basis]}</span>
          {help.item && <span className="mut small"> {help.item.title}</span>}
        </p>
      )}
      {help.points ? (
        <ul className={`glance ${help.basis === "none" ? "long" : ""}`}>
          {help.points.map((p) => (
            <li key={p} className="arrive">
              {p}
            </li>
          ))}
        </ul>
      ) : (
        soon(3)
      )}
      {help.say ? (
        <div className="better arrive">
          <p className="mut small">One way to say it</p>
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
}: {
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
              audio”. Recall uses only the sound.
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
/** A small window that stays above other apps, in browsers that have one. Anyone who sees the screen sees it too. */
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
    const w = await (window as PipWindow).documentPictureInPicture!.requestWindow({ width: 420, height: 460 });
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
