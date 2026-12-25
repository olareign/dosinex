"use client";

import type { CallLine, Speaker } from "@dosinex/recall";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Heard, type Listener, listenOnline, microphone, NotOnline, WHOLE_ROOM } from "./listen";
import { playSample, type Sample } from "./sample";
import { listenHere, speechProblem } from "./speech";
import { type HeardLine, NO_SIDES, type Run, sided, type Sides, swapped } from "./voices";

/*
 * Listening to a call. With the call in a browser tab, the tab is the other side and the microphone is the person, so
 * both are known. Otherwise one microphone hears the whole room. The sound itself is never kept.
 */

export const HEAR = {
  tab: "Browser tab",
  computer: "This computer",
  mic: "Microphone",
  sample: "Sample call",
} as const;
export type Hear = keyof typeof HEAR;

class NoSound extends Error {
  override name = "NoSound";
}
/** The sound of the tab or the whole computer. The browser asks the person which one, and shows that it is shared. */
async function sharedSound(whole: boolean, see: boolean): Promise<MediaStream> {
  // Chrome only offers sound together with the picture. It is only looked at when the person takes a screenshot, and
  // asked for tiny when they cannot.
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: {
      ...(see
        ? { width: { ideal: 2560 }, height: { ideal: 1600 }, frameRate: 3 }
        : { width: 160, height: 90, frameRate: 1 }),
      ...(whole && { displaySurface: "monitor" }),
    },
    audio: true,
    ...(whole && { systemAudio: "include", monitorTypeSurfaces: "include" }),
    selfBrowserSurface: "exclude",
  } as DisplayMediaStreamOptions);
  if (s.getAudioTracks().length) return s;
  s.getTracks().forEach((t) => t.stop());
  throw new NoSound();
}
/** Whether this browser can hear another tab. Phones cannot. */
export const canHearTabs = () =>
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

function problemOf(err: unknown, hear: Hear): string {
  if (err instanceof NoSound && hear === "computer")
    return "Your screen was shared without its sound. Start again, pick “Entire screen” and switch on “Also share system audio”. If that switch is missing, your browser cannot do this yet: use the microphone with the call on speaker.";
  if (err instanceof NoSound)
    return "That tab was shared without its sound. Start again, pick the tab with your call and switch on “Also share tab audio”.";
  if (hear === "computer" && err instanceof Error && err.name === "NotAllowedError")
    return "Nothing was shared, so the call cannot be heard. Start again and pick your whole screen, or use the microphone.";
  if (hear === "tab" && err instanceof Error && err.name === "NotAllowedError")
    return "No tab was shared, so nothing can be heard. Start again and pick the tab with your call, or use the microphone.";
  if ((hear === "tab" || hear === "computer") && err instanceof NotOnline)
    return "Hearing a call this way is not available just now. Use the microphone and put the call on speaker.";
  return speechProblem(err).replace("type your answer", "press Help me now after typing the question");
}

type Line = HeardLine & { part?: string };
type Kept = { lines: Line[]; seconds: number; sides: Sides };
const place = (id: string) => `recall-call-${id}`;
const kept = (id: string): Kept => {
  try {
    const had = JSON.parse(sessionStorage.getItem(place(id)) ?? "null") as Partial<Kept> | null;
    return {
      // Kept by the version before this one, a line had no number.
      lines: (had?.lines ?? []).map((l, i) => ({ ...l, id: l.id ?? i + 1, at: l.at ?? 0 })),
      seconds: had?.seconds ?? 0,
      sides: had?.sides ?? NO_SIDES,
    };
  } catch {
    return { lines: [], seconds: 0, sides: NO_SIDES };
  }
};
/** Words live in this tab only until the remarks are written. */
export const forget = (id: string) => {
  try {
    sessionStorage.removeItem(place(id));
  } catch {
    // A browser that keeps nothing has nothing to forget.
  }
};

export type CallState = "off" | "starting" | "on" | "paused";
export function useCallListener(
  id: string,
  hints: string[],
  /** The account has the natural voice, for the made-up interviewer. */
  natural: boolean,
  /** Screenshots are on offer, so a shared screen is asked for sharp enough to read. */
  see: boolean,
  onLine: (line: HeardLine, all: HeardLine[]) => void,
  /** The screen shared for the sound. */
  onScreen: (s: MediaStream) => void,
) {
  const [state, setState] = useState<CallState>("off");
  const [raw, setRaw] = useState<Line[]>([]);
  const [sides, setSides] = useState<Sides>(NO_SIDES);
  /** One microphone hears everyone, and the voices are being told apart. */
  const [apart, setApart] = useState(false);
  /** Waiting for the person to say the test sentence. "again": it was heard, but not whose voice it was. */
  const [checking, setChecking] = useState<false | "say" | "again">(false);
  const check = useRef(false);
  const lines = useMemo(() => sided(raw, sides), [raw, sides]);
  const [now, setNow] = useState<Partial<Record<Speaker, string>>>({});
  const [seconds, setSeconds] = useState(0);
  const at = useRef(0);
  useEffect(() => {
    at.current = seconds;
  }, [seconds]);
  const [problem, setProblem] = useState("");
  const [progress, setProgress] = useState(0);
  const all = useRef<Line[]>([]);
  const side = useRef<Sides>(NO_SIDES);
  const ends = useRef<(() => void)[]>([]);
  const mutes = useRef<((on: boolean) => void)[]>([]);
  const sample = useRef<Sample | null>(null);
  const silent = useRef(false);
  const [quiet, setQuiet] = useState(false);
  const turn = useRef(0);
  const tell = useRef({ onLine, onScreen });
  useEffect(() => {
    tell.current = { onLine, onScreen };
  }, [onLine, onScreen]);
  const setAll = useCallback((next: Line[]) => {
    all.current = next;
    setRaw(next);
  }, []);
  const setSide = useCallback((next: Sides) => {
    side.current = next;
    setSides(next);
  }, []);

  // After a reload the words are still here; only listening has to be started again.
  useEffect(() => {
    const t = setTimeout(() => {
      const had = kept(id);
      setAll(had.lines);
      setSide(had.sides);
      setSeconds(had.seconds);
    });
    return () => clearTimeout(t);
  }, [id, setAll, setSide]);
  useEffect(() => {
    if (state !== "on" || checking) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state, checking]);
  useEffect(() => {
    if (!raw.length) return;
    try {
      sessionStorage.setItem(place(id), JSON.stringify({ lines: raw, seconds, sides } satisfies Kept));
    } catch {
      // Without storage a reload loses the words; the call itself carries on.
    }
  }, [id, raw, seconds, sides]);

  const add = useCallback(
    (line: CallLine & { part?: string }) => {
      const made: Line = { ...line, id: Math.floor(all.current.at(-1)?.id ?? 0) + 1, at: at.current };
      setAll([...all.current, made]);
      const now = sided(all.current, side.current);
      tell.current.onLine(now.at(-1)!, now);
    },
    [setAll],
  );
  const checked = useCallback(() => {
    check.current = false;
    setChecking(false);
  }, []);
  /** The words were shown at once; now it is known who said them. Two people in one stretch become two lines. */
  const placed = useCallback(
    (part: string, runs: Run[]) => {
      if (check.current) {
        const voice = runs.find((r) => r.voice)?.voice;
        if (!voice) return setChecking("again");
        setSide({ ...side.current, mine: { ...side.current.mine, [voice.split(":")[0]!]: voice } });
        return checked();
      }
      const i = all.current.findIndex((l) => l.part === part);
      const was = all.current[i];
      if (!was || !runs.length) return;
      // Numbers only have to differ and stay in order, so the extra lines take the gap before the next whole one.
      const now = runs.map((r, k) => ({ ...was, id: was.id + k / 100, text: r.text.slice(0, 2000), voice: r.voice }));
      setAll([...all.current.slice(0, i), ...now, ...all.current.slice(i + 1)]);
    },
    [checked, setAll, setSide],
  );
  const close = useCallback(() => {
    turn.current++;
    ends.current.forEach((end) => end());
    ends.current = [];
    mutes.current = [];
    setNow({});
    checked();
  }, [checked]);
  useEffect(() => close, [close]);

  const start = useCallback(
    async (hear: Hear) => {
      close();
      const mine = turn.current;
      const current = () => turn.current === mine;
      setProblem("");
      setProgress(0);
      setState("starting");
      const hooks = (who: Speaker): Heard => ({
        onOpen: () => undefined,
        onText: (text) => current() && setNow((n) => ({ ...n, [who]: text })),
        onLine: (text, part) => {
          if (!current()) return;
          setNow((n) => ({ ...n, [who]: "" }));
          // The test sentence is not part of the call.
          if (!check.current) add({ who, text: text.slice(0, 2000), part });
        },
        onVoices: (part, runs) => current() && placed(part, runs),
        onSame: (from, to) => current() && setSide({ ...side.current, merged: { ...side.current.merged, [from]: to } }),
        onLost: () => {
          if (!current()) return;
          setProblem("Listening stopped. What was heard so far is kept. Press Carry on to listen again.");
          close();
          setState("off");
        },
      });
      const hold = (l: Listener) => {
        ends.current.push(l.close);
        mutes.current.push(l.mute);
        // It was stopped while it was still starting.
        if (!current()) l.close();
      };
      try {
        if (hear === "sample") {
          sample.current = playSample(natural, silent.current, {
            onText: (who, text) => hooks(who).onText(text),
            onLine: (line) => current() && add(line),
          });
          ends.current.push(sample.current.close);
          mutes.current.push(sample.current.hold);
        } else if (hear !== "mic") {
          const tab = await sharedSound(hear === "computer", see);
          ends.current.push(() => tab.getTracks().forEach((t) => t.stop()));
          if (!current()) return tab.getTracks().forEach((t) => t.stop());
          if (see) tell.current.onScreen(tab);
          tab.getAudioTracks()[0]!.addEventListener("ended", hooks("them").onLost);
          hold(await listenOnline(hints, hooks("them"), () => Promise.resolve(new MediaStream(tab.getAudioTracks()))));
          // The other side matters most. Without a microphone the call still gets help, only no remarks on answers.
          await listenOnline(hints, hooks("me")).then(hold, (err: unknown) => {
            console.error("[call] without the microphone:", err instanceof Error ? err.name : "unknown");
            if (current()) setProblem("Your own voice is not heard, so the remarks cannot cover your answers.");
          });
        } else {
          // Only before the first words: later, the call is already going on.
          const first = !all.current.length;
          check.current = first;
          const l = await listenOnline(hints, hooks("room"), () => microphone(WHOLE_ROOM), true).catch(
            (err: unknown): Promise<Listener> => {
              if (!(err instanceof NotOnline)) throw err;
              return listenHere(hints, (f) => current() && setProgress(f), hooks("room"), WHOLE_ROOM);
            },
          );
          hold(l);
          if (current()) {
            setApart(!!l.apart);
            if (!l.apart) checked();
            else if (check.current) setChecking("say");
          }
        }
        if (current()) setState("on");
      } catch (err) {
        if (!current()) return;
        console.error("[call]", err instanceof Error ? err.name : "unknown");
        close();
        setProblem(problemOf(err, hear));
        setState("off");
      }
    },
    [add, checked, close, hints, natural, placed, see, setSide],
  );
  const pause = useCallback((on: boolean) => {
    mutes.current.forEach((mute) => mute(on));
    setState(on ? "paused" : "on");
  }, []);
  const stop = useCallback(() => {
    close();
    setState("off");
  }, [close]);
  /** Turns the made-up interviewer's voice off and on. */
  const hushed = useCallback((on: boolean) => {
    silent.current = on;
    setQuiet(on);
    sample.current?.quiet(on);
  }, []);
  const swap = useCallback(() => setSide(swapped(all.current, side.current)), [setSide]);
  /** The person says who said one line. */
  const say = useCallback(
    (line: number, who: "me" | "them") => setAll(all.current.map((l) => (l.id === line ? { ...l, who } : l))),
    [setAll],
  );
  return {
    state,
    lines,
    now,
    seconds,
    problem,
    progress,
    quiet,
    apart,
    checking,
    checked,
    swap,
    say,
    hushed,
    add,
    start,
    pause,
    stop,
  };
}
