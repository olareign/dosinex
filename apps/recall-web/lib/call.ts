"use client";

import type { CallLine, Speaker } from "@dosinex/recall";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Heard, type Listener, listenOnline, NotOnline } from "./listen";
import { listenHere, speechProblem } from "./speech";

/*
 * Listening to a call. With the call in a browser tab, the tab is the other side and the microphone is the person, so
 * both are known. Otherwise one microphone hears the whole room. The sound itself is never kept.
 */

export const HEAR = { tab: "Browser tab", mic: "Microphone", sample: "Sample call" } as const;
export type Hear = keyof typeof HEAR;

/** Both voices are made up. It uses the same help as a real call. */
const SAMPLE: [after: number, line: CallLine][] = [
  [1200, { who: "them", text: "Thanks for joining. I have read your CV, so let's go straight in." }],
  [2200, { who: "them", text: "Tell me about a time something went wrong at work." }],
  [
    9000,
    {
      who: "me",
      text: "One night a job ran twice and some people were paid twice. I stopped it first, so nothing else could go out, and then I found the cause.",
    },
  ],
  [2500, { who: "them", text: "And how do you help someone new on your team?" }],
  [
    9000,
    {
      who: "me",
      text: "I sat with a new teammate for half an hour every morning, because they were stuck. In six weeks they finished their first piece of work alone. I learned to ask how people like to be helped.",
    },
  ],
  [2500, { who: "them", text: "Have you ever managed a budget for a large team?" }],
  [8000, { who: "me", text: "Not yet. The closest I have come is planning the hours for a team of three." }],
  [2000, { who: "them", text: "Great, that is everything from me. Thank you for your time." }],
];

class NoSound extends Error {
  override name = "NoSound";
}
/** The sound of the tab the person picks. The browser asks them which one, and shows that it is shared. */
async function tabSound(): Promise<MediaStream> {
  // Chrome only offers sound together with the picture. The picture is never looked at, so it is asked for tiny.
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: { width: 160, height: 90, frameRate: 1 },
    audio: true,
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
  if (err instanceof NoSound)
    return "That tab was shared without its sound. Start again, pick the tab with your call and switch on “Also share tab audio”.";
  if (hear === "tab" && err instanceof Error && err.name === "NotAllowedError")
    return "No tab was shared, so nothing can be heard. Start again and pick the tab with your call, or use the microphone.";
  if (hear === "tab" && err instanceof NotOnline)
    return "Hearing a tab is not available just now. Use the microphone and put the call on speaker.";
  return speechProblem(err).replace("type your answer", "press Help me now after typing the question");
}

type Kept = { lines: CallLine[]; seconds: number };
const place = (id: string) => `recall-call-${id}`;
const kept = (id: string): Kept => {
  try {
    return (JSON.parse(sessionStorage.getItem(place(id)) ?? "null") as Kept | null) ?? { lines: [], seconds: 0 };
  } catch {
    return { lines: [], seconds: 0 };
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
export function useCallListener(id: string, hints: string[], onLine: (line: CallLine, all: CallLine[]) => void) {
  const [state, setState] = useState<CallState>("off");
  const [lines, setLines] = useState<CallLine[]>([]);
  const [now, setNow] = useState<Partial<Record<Speaker, string>>>({});
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState("");
  const [progress, setProgress] = useState(0);
  const all = useRef<CallLine[]>([]);
  const ends = useRef<(() => void)[]>([]);
  const mutes = useRef<((on: boolean) => void)[]>([]);
  const turn = useRef(0);
  const tell = useRef(onLine);
  useEffect(() => {
    tell.current = onLine;
  }, [onLine]);

  // After a reload the words are still here; only listening has to be started again.
  useEffect(() => {
    const t = setTimeout(() => {
      const had = kept(id);
      all.current = had.lines;
      setLines(had.lines);
      setSeconds(had.seconds);
    });
    return () => clearTimeout(t);
  }, [id]);
  useEffect(() => {
    if (state !== "on") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (!lines.length) return;
    try {
      sessionStorage.setItem(place(id), JSON.stringify({ lines, seconds } satisfies Kept));
    } catch {
      // Without storage a reload loses the words; the call itself carries on.
    }
  }, [id, lines, seconds]);

  const add = useCallback((line: CallLine) => {
    all.current = [...all.current, line];
    setLines(all.current);
    tell.current(line, all.current);
  }, []);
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
      close();
      const mine = turn.current;
      const current = () => turn.current === mine;
      setProblem("");
      setProgress(0);
      setState("starting");
      const hooks = (who: Speaker): Heard => ({
        onOpen: () => undefined,
        onText: (text) => current() && setNow((n) => ({ ...n, [who]: text })),
        onLine: (text) => {
          if (!current()) return;
          setNow((n) => ({ ...n, [who]: "" }));
          add({ who, text: text.slice(0, 2000) });
        },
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
          let at = 0;
          let timer: ReturnType<typeof setTimeout>;
          const next = () => {
            const step = SAMPLE[at++];
            if (!step) return;
            timer = setTimeout(() => {
              add(step[1]);
              next();
            }, step[0]);
          };
          next();
          ends.current.push(() => clearTimeout(timer));
          mutes.current.push((on) => {
            clearTimeout(timer);
            if (on) at--;
            else next();
          });
        } else if (hear === "tab") {
          const tab = await tabSound();
          ends.current.push(() => tab.getTracks().forEach((t) => t.stop()));
          if (!current()) return tab.getTracks().forEach((t) => t.stop());
          tab.getAudioTracks()[0]!.addEventListener("ended", hooks("them").onLost);
          hold(await listenOnline(hints, hooks("them"), () => Promise.resolve(new MediaStream(tab.getAudioTracks()))));
          // The other side matters most. Without a microphone the call still gets help, only no remarks on answers.
          await listenOnline(hints, hooks("me")).then(hold, (err: unknown) => {
            console.error("[call] without the microphone:", err instanceof Error ? err.name : "unknown");
            if (current()) setProblem("Your own voice is not heard, so the remarks cannot cover your answers.");
          });
        } else {
          hold(
            await listenOnline(hints, hooks("room")).catch((err: unknown) => {
              if (!(err instanceof NotOnline)) throw err;
              return listenHere(hints, (f) => current() && setProgress(f), hooks("room"));
            }),
          );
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
    [add, close, hints],
  );
  const pause = useCallback((on: boolean) => {
    mutes.current.forEach((mute) => mute(on));
    setState(on ? "paused" : "on");
  }, []);
  const stop = useCallback(() => {
    close();
    setState("off");
  }, [close]);
  return { state, lines, now, seconds, problem, progress, add, start, pause, stop };
}
