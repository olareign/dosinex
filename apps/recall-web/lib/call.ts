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

/** "tab": the call's tab, lent by the extension. "share": the sound of a tab or of the whole computer. "mic": one microphone hears the room. */
export type Hear = "tab" | "share" | "mic" | "sample";

/**
 * The browser asks the person what to share, every time: no page can choose for them. Everything is on offer in one
 * question, and the sound is asked for wherever the browser has it.
 */
const shareCall = (see: boolean): Promise<MediaStream> =>
  // Chrome only offers sound together with the picture. It is only looked at when the person takes a screenshot, and
  // asked for tiny when they cannot.
  navigator.mediaDevices.getDisplayMedia({
    video: see
      ? { width: { ideal: 2560 }, height: { ideal: 1600 }, frameRate: 3 }
      : { width: 160, height: 90, frameRate: 1 },
    audio: true,
    systemAudio: "include",
    windowAudio: "system",
    monitorTypeSurfaces: "include",
    selfBrowserSurface: "exclude",
  } as DisplayMediaStreamOptions);
/** Whether this browser can share a call. Phones cannot. */
export const canShare = () =>
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";

const ON_SPEAKER = "recall-on-speaker";
/** The last call was on speaker, so the next one most likely is too. */
export const wasOnSpeaker = () => {
  try {
    return localStorage.getItem(ON_SPEAKER) === "1";
  } catch {
    return false;
  }
};
export const rememberSpeaker = (yes: boolean) => {
  try {
    if (yes) localStorage.setItem(ON_SPEAKER, "1");
    else localStorage.removeItem(ON_SPEAKER);
  } catch {
    // Then the next call simply starts with the button again.
  }
};

const problemOf = (err: unknown, how: Hear): string =>
  how === "tab"
    ? "The call's tab cannot be heard yet. Go to it, press the Recall button in your browser's toolbar, then come back and press Start listening."
    : how === "share"
      ? "Nothing was shared, so the call cannot be heard yet. Press Start listening and pick your call, or put it on speaker."
      : speechProblem(err).replace("type your answer", "press Help me now after typing the question");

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
  /** The sound of the call's tab, from the extension. */
  tabSound: (see: boolean) => Promise<MediaStream>,
) {
  const [state, setState] = useState<CallState>("off");
  const [raw, setRaw] = useState<Line[]>([]);
  const [sides, setSides] = useState<Sides>(NO_SIDES);
  /** One microphone hears everyone, and the voices are being told apart. */
  const [apart, setApart] = useState(false);
  const [via, setVia] = useState<Hear | null>(null);
  /** The call was shared, but could not be heard that way. "silent": it came without sound. "away": the service is. */
  const [without, setWithout] = useState<"" | "silent" | "away">("");
  const picking = useRef(false);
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
    if (state !== "on") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);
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
  /** The words were shown at once; now it is known who said them. Two people in one stretch become two lines. */
  const placed = useCallback(
    (part: string, runs: Run[]) => {
      const i = all.current.findIndex((l) => l.part === part);
      const was = all.current[i];
      if (!was || !runs.length) return;
      // Numbers only have to differ and stay in order, so the extra lines take the gap before the next whole one.
      const now = runs.map((r, k) => ({ ...was, id: was.id + k / 100, text: r.text.slice(0, 2000), voice: r.voice }));
      setAll([...all.current.slice(0, i), ...now, ...all.current.slice(i + 1)]);
    },
    [setAll],
  );
  const close = useCallback(() => {
    turn.current++;
    ends.current.forEach((end) => end());
    ends.current = [];
    mutes.current = [];
    setNow({});
  }, []);
  useEffect(() => close, [close]);

  const start = useCallback(
    async (hear: Hear) => {
      // One question from the browser at a time.
      if (picking.current) return;
      let screen: MediaStream | null = null;
      if (hear === "share" || hear === "tab") {
        // Someone who is already heard stays heard until there is something better.
        const heard = ends.current.length > 0;
        const before = turn.current;
        picking.current = true;
        if (!heard) {
          setProblem("");
          setState("starting");
        }
        try {
          screen = await (hear === "tab" ? tabSound(see) : shareCall(see));
        } catch (err) {
          console.error("[call] not shared:", err instanceof Error ? err.name : "unknown");
          if (!heard && turn.current === before) {
            setProblem(problemOf(err, hear));
            setState("off");
          }
          return;
        } finally {
          picking.current = false;
        }
        // They left, or ended the call, while the browser was asking.
        if (turn.current !== before) return screen.getTracks().forEach((t) => t.stop());
      }
      close();
      const mine = turn.current;
      const current = () => turn.current === mine;
      setProblem("");
      setWithout("");
      setApart(false);
      setProgress(0);
      setState("starting");
      const hooks = (who: Speaker): Heard => ({
        onOpen: () => undefined,
        onText: (text) => current() && setNow((n) => ({ ...n, [who]: text })),
        onLine: (text, part) => {
          if (!current()) return;
          setNow((n) => ({ ...n, [who]: "" }));
          add({ who, text: text.slice(0, 2000), part });
        },
        onVoices: (part, runs) => current() && placed(part, runs),
        onSame: (from, to) => current() && setSide({ ...side.current, merged: { ...side.current.merged, [from]: to } }),
        onLost: () => {
          if (!current()) return;
          setProblem("Listening stopped. What was heard so far is kept. Press Start listening to carry on.");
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
      /** False when the call cannot be heard this way. What was shared stays, for screenshots. */
      const throughShare = async (shared: MediaStream): Promise<boolean> => {
        const sound = shared.getAudioTracks();
        if (see || sound.length) ends.current.push(() => shared.getTracks().forEach((t) => t.stop()));
        else shared.getTracks().forEach((t) => t.stop());
        if (hear === "tab" && sound.length) {
          // A tab that is heard this way goes silent for the person, so it is played to them from here.
          const speaker = new Audio();
          speaker.srcObject = new MediaStream(sound);
          void speaker
            .play()
            .catch(() => setProblem("Your call's sound could not be played. Press End, and start again."));
          ends.current.push(() => {
            speaker.pause();
            speaker.srcObject = null;
          });
        }
        if (see) tell.current.onScreen(shared);
        if (!sound.length) {
          setWithout("silent");
          return false;
        }
        try {
          hold(await listenOnline(hints, hooks("them"), () => Promise.resolve(new MediaStream(sound))));
        } catch (err) {
          if (!(err instanceof NotOnline)) throw err;
          if (current()) setWithout("away");
          return false;
        }
        if (!current()) return true;
        sound[0]!.addEventListener("ended", hooks("them").onLost);
        rememberSpeaker(false);
        setVia("share");
        // The other side matters most. Without a microphone the call still gets help, only no remarks on answers.
        await listenOnline(hints, hooks("me")).then(hold, (err: unknown) => {
          console.error("[call] without the microphone:", err instanceof Error ? err.name : "unknown");
          if (current()) setProblem("Your own voice is not heard, so the remarks cannot cover your answers.");
        });
        return true;
      };
      const throughMicrophone = async () => {
        if (!current()) return;
        const l = await listenOnline(hints, hooks("room"), () => microphone(WHOLE_ROOM), true).catch(
          (err: unknown): Promise<Listener> => {
            if (!(err instanceof NotOnline)) throw err;
            return listenHere(hints, (f) => current() && setProgress(f), hooks("room"), WHOLE_ROOM);
          },
        );
        hold(l);
        if (!current()) return;
        setApart(!!l.apart);
        setVia("mic");
      };
      try {
        if (hear === "sample") {
          sample.current = playSample(natural, silent.current, {
            onText: (who, text) => hooks(who).onText(text),
            onLine: (line) => current() && add(line),
          });
          ends.current.push(sample.current.close);
          mutes.current.push(sample.current.hold);
          setVia("sample");
        } else if (!(screen && (await throughShare(screen)))) await throughMicrophone();
        if (current()) setState("on");
      } catch (err) {
        if (!current()) return;
        console.error("[call]", err instanceof Error ? err.name : "unknown");
        close();
        setProblem(problemOf(err, "mic"));
        setState("off");
      }
    },
    [add, close, hints, natural, placed, see, setSide, tabSound],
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
    via,
    without,
    swap,
    say,
    hushed,
    add,
    start,
    pause,
    stop,
  };
}
