"use client";

import type { CallLine, Speaker } from "@dosinex/recall";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Meter, meter } from "./level";
import { type Heard, type Listener, listenOnline, microphone, NotOnline, WHOLE_ROOM } from "./listen";
import { playSample, type Sample } from "./sample";
import { listenHere, speechProblem } from "./speech";
import { echoes, type HeardLine, NO_SIDES, type Run, sided, type Sides } from "./voices";

/*
 * Listening to a call. With the call in a browser tab, the tab is the other side and the microphone is the person, so
 * both are known. Otherwise one microphone hears the whole room. The sound itself is never kept.
 */

/** "share": the sound of a tab or of the whole computer. "mic": one microphone hears the room. */
export type Hear = "share" | "mic" | "sample";

/**
 * The browser asks the person what to share, every time: no page can choose for them. Everything is on offer in one
 * question, and the sound is asked for wherever the browser has it.
 */
export const shareCall = (see: boolean): Promise<MediaStream> =>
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
  how === "share"
    ? "Nothing was shared, so the call cannot be heard yet. Press Carry on listening and pick your call, or put it on speaker."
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

/** Seconds within which the microphone may repeat what the other side said. */
const ECHO = 15;
const BLINK = 1500;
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
  /** How loud the call and the microphone are, as they are heard. Must not change between renders. */
  onSound?: (level: number) => void,
) {
  const [state, setState] = useState<CallState>("off");
  const [raw, setRaw] = useState<Line[]>([]);
  const [sides, setSides] = useState<Sides>(NO_SIDES);
  const [via, setVia] = useState<Hear | null>(null);
  /**
   * The call was shared, but could not be heard that way. "silent": it came without sound. "away": the service is.
   * "here": this device hears the shared call by itself, and only the other side of it.
   */
  const [without, setWithout] = useState<"" | "silent" | "away" | "here">("");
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
  /** Which sides are cut off right now. They are on their way back by themselves. */
  const [cut, setCut] = useState<Speaker[]>([]);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    // Every ten minutes a new connection takes over within a second. Nobody has to read about that.
    const t = setTimeout(() => setBroken(cut.length > 0), cut.length ? BLINK : 0);
    return () => clearTimeout(t);
  }, [cut]);
  /** It was heard, and then it was not. */
  const [lost, setLost] = useState(false);
  const all = useRef<Line[]>([]);
  const side = useRef<Sides>(NO_SIDES);
  const ends = useRef<(() => void)[]>([]);
  const mutes = useRef<((on: boolean) => void)[]>([]);
  const renews = useRef<(() => void)[]>([]);
  const sample = useRef<Sample | null>(null);
  const silent = useRef(false);
  const [quiet, setQuiet] = useState(false);
  const turn = useRef(0);
  const tell = useRef({ onLine, onScreen, onSound });
  useEffect(() => {
    tell.current = { onLine, onScreen, onSound };
  }, [onLine, onScreen, onSound]);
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
    // Pass time stops while the connection is lost or broken: nothing is heard, so nothing is counted.
    if (state !== "on" || lost || broken) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state, lost, broken]);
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
      // Without headphones the microphone hears the other side as well. Those words are theirs, and are already there.
      const recent = all.current.filter((l) => made.at - l.at <= ECHO);
      if (
        made.who === "me" &&
        echoes(
          made.text,
          recent.filter((l) => l.who === "them").map((l) => l.text),
        )
      )
        return;
      const kept =
        made.who === "them"
          ? all.current.filter((l) => !(l.who === "me" && recent.includes(l) && echoes(l.text, [made.text])))
          : all.current;
      setAll([...kept, made]);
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
    renews.current = [];
    setCut([]);
    setNow({});
  }, []);
  useEffect(() => close, [close]);

  const start = useCallback(
    async (hear: Hear, ready?: MediaStream) => {
      // One question from the browser at a time.
      if (picking.current) return;
      let screen: MediaStream | null = ready ?? null;
      if (hear === "share" && !ready) {
        // Someone who is already heard stays heard until there is something better.
        const heard = ends.current.length > 0;
        const before = turn.current;
        picking.current = true;
        if (!heard) {
          setProblem("");
          setState("starting");
        }
        try {
          screen = await shareCall(see);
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
        onBreak: (is) => current() && setCut((all) => [...all.filter((w) => w !== who), ...(is ? [who] : [])]),
        onLost: () => {
          if (!current()) return;
          // The other side is still heard, and that is what the answers need.
          if (who === "me") {
            setCut((all) => all.filter((w) => w !== who));
            return setProblem("Your own voice is not heard any more, so the remarks may miss some of your answers.");
          }
          setProblem("Listening stopped. What was heard so far is kept. Press Reconnect.");
          setLost(true);
          close();
          setState("off");
        },
      });
      /** Measures how loud a side is beside whoever listens to it. One measure a side: a new microphone replaces the old. */
      const meters = new Map<Speaker, Meter>();
      const measured = (who: Speaker, open: () => Promise<MediaStream>) => async () => {
        const media = await open();
        if (!tell.current.onSound || !current()) return media;
        meters.get(who)?.close();
        meters.set(
          who,
          meter(media, (level) => current() && tell.current.onSound?.(level)),
        );
        return media;
      };
      ends.current.push(() => meters.forEach((m) => m.close()));
      mutes.current.push((on) => meters.forEach((m) => m.mute(on)));
      const hold = (l: Listener) => {
        ends.current.push(l.close);
        mutes.current.push(l.mute);
        if (l.again) renews.current.push(l.again);
        // It was stopped while it was still starting.
        if (!current()) l.close();
      };
      /** The person's own device, which costs nothing and needs nobody else. The first time it downloads a listener. */
      const throughDevice = async (who: Speaker, open: () => Promise<MediaStream>) =>
        hold(await listenHere(hints, (f) => current() && setProgress(f), hooks(who), measured(who, open)));
      /** The device is taking over and hears nothing yet, so the page must not say that it listens. */
      let moving = false;
      /** Online listening stopped being on offer in the middle of the call. */
      const carryOn = (who: Speaker, open: () => Promise<MediaStream>) => () => {
        if (!current()) return;
        setCut((all) => all.filter((w) => w !== who));
        setProgress(0);
        moving = true;
        setState("starting");
        throughDevice(who, open).then(
          () => {
            moving = false;
            if (current()) setState("on");
          },
          (err: unknown) => {
            console.error("[call] not on this device:", err instanceof Error ? err.name : "unknown");
            hooks(who).onLost();
          },
        );
      };
      /** False when the call cannot be heard this way. What was shared stays, for screenshots. */
      const throughShare = async (shared: MediaStream): Promise<boolean> => {
        const sound = shared.getAudioTracks();
        if (see || sound.length) ends.current.push(() => shared.getTracks().forEach((t) => t.stop()));
        else shared.getTracks().forEach((t) => t.stop());
        if (see) tell.current.onScreen(shared);
        if (!sound.length) {
          setWithout("silent");
          return false;
        }
        // Online listening has the shared sound itself, so it notices when that stops. It also lets go of it when it ends,
        // so a copy is kept for this device to take over with.
        const spare = sound.map((t) => t.clone());
        ends.current.push(() => spare.forEach((t) => t.stop()));
        const theirs = () => Promise.resolve(new MediaStream(spare.map((t) => t.clone())));
        let here = false;
        const device = carryOn("them", theirs);
        const onAway = () => {
          here = true;
          if (current()) setWithout("here");
          device();
        };
        try {
          hold(
            await listenOnline(
              hints,
              { ...hooks("them"), onAway },
              measured("them", () => Promise.resolve(new MediaStream(sound))),
            ),
          );
        } catch (err) {
          if (!(err instanceof NotOnline)) throw err;
          if (!current()) return true;
          try {
            await throughDevice("them", theirs);
            here = true;
            if (current()) setWithout("here");
          } catch (err) {
            console.error("[call] not on this device:", err instanceof Error ? err.name : "unknown");
            if (current()) setWithout("away");
            return false;
          }
        }
        if (!current()) return true;
        spare[0]!.addEventListener("ended", hooks("them").onLost);
        rememberSpeaker(false);
        setVia("share");
        // One device cannot follow two people at once, and the other side is what the answers need.
        if (here) return true;
        // The other side matters most. Without a microphone the call still gets help, only no remarks on answers.
        await listenOnline(
          hints,
          { ...hooks("me"), onAway: () => current() && setCut((all) => all.filter((w) => w !== "me")) },
          measured("me", () => microphone()),
        ).then(hold, (err: unknown) => {
          console.error("[call] without the microphone:", err instanceof Error ? err.name : "unknown");
          if (current()) setProblem("Your own voice is not heard, so the remarks cannot cover your answers.");
        });
        return true;
      };
      const throughMicrophone = async () => {
        if (!current()) return;
        const room = () => microphone(WHOLE_ROOM);
        await listenOnline(
          hints,
          { ...hooks("room"), onAway: carryOn("room", room) },
          measured("room", room),
          true,
        ).then(hold, (err: unknown) => {
          if (!(err instanceof NotOnline)) throw err;
          return throughDevice("room", room);
        });
        if (!current()) return;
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
        if (current()) {
          setLost(false);
          if (!moving) setState("on");
        }
      } catch (err) {
        if (!current()) return;
        console.error("[call]", err instanceof Error ? err.name : "unknown");
        close();
        setProblem(problemOf(err, "mic"));
        setState("off");
      }
    },
    [add, close, hints, natural, placed, see, setSide],
  );
  const pause = useCallback((on: boolean) => {
    mutes.current.forEach((mute) => mute(on));
    setState(on ? "paused" : "on");
  }, []);
  /** Connects afresh, at once. */
  const renew = useCallback(() => renews.current.forEach((r) => r()), []);
  const stop = useCallback(() => {
    close();
    setLost(false);
    setState("off");
  }, [close]);
  /** Turns the made-up interviewer's voice off and on. */
  const hushed = useCallback((on: boolean) => {
    silent.current = on;
    setQuiet(on);
    sample.current?.quiet(on);
  }, []);
  return {
    state,
    lines,
    now,
    seconds,
    problem,
    broken,
    lost,
    renew,
    progress,
    quiet,
    via,
    without,
    hushed,
    add,
    start,
    pause,
    stop,
  };
}
