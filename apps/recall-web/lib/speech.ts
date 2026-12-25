"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type Heard, type Listener, listenOnline, NotOnline } from "./listen";

/*
 * Turning speech into words. Online when the account has it: it starts at once and copes far better with accents. On
 * the person's own device otherwise (the demo, or when the service is away): then the sound never leaves the browser,
 * and only the engine and its language files are downloaded, once.
 */

type Engine = typeof import("@moonshine-ai/moonshine-wasm");
type Mic = InstanceType<Engine["MicTranscriber"]>;
let engine: Promise<Engine> | undefined;
// Served as plain files (scripts/copy-speech.mjs), because the engine starts its own workers from beside itself.
const loadEngine = (): Promise<Engine> => {
  engine ??= import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ `${location.origin}/speech/index.js`
  ) as Promise<Engine>;
  engine.catch(() => (engine = undefined));
  return engine;
};

export type SpeechState = "off" | "loading" | "listening" | "paused";
/** What went wrong, in words the person can act on. */
export function speechProblem(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Your browser is blocking the microphone. Allow it in the address bar, or type your answer.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No microphone was found. Plug one in, or type your answer.";
  if (name === "NotReadableError")
    return "Another app is using the microphone. Close it and try again, or type your answer.";
  return "Listening could not start on this device. You can type your answer instead.";
}

export async function listenHere(
  hints: string[],
  onProgress: (f: number) => void,
  heard: Heard,
  /** How the microphone is opened. The browser's own way takes out what the speakers play. */
  audio: MediaTrackConstraints | true = true,
): Promise<Listener> {
  // Ask for the microphone first, so nobody waits for a download only to be refused.
  (await navigator.mediaDevices.getUserMedia({ audio })).getTracks().forEach((t) => t.stop());
  const { MicTranscriber, ModelArch } = await loadEngine();
  const m: Mic = new MicTranscriber()
    // Measured on 23 Dec 2026: the smaller model is clearly worse on Nigerian and Indian accents, and the bigger one
    // is no better for twice the download.
    .modelArch(ModelArch.SmallStreaming)
    .audioConstraints(audio)
    .onProgress((f) => Number.isFinite(f) && onProgress(f))
    .onText(heard.onText)
    .onLine((l) => l.text.trim() && heard.onLine(l.text.trim()))
    .onError((err) => {
      console.error("[speech]", err.name);
      heard.onLost();
    });
  try {
    await m.load();
    if (hints.length) m.setKeyterms(hints);
    await m.start();
  } catch (err) {
    m.close();
    throw err;
  }
  return {
    mute: (on) => m.mute(on),
    stop: async () => {
      await m.stop().catch(() => undefined);
      m.close();
    },
    close: () =>
      void m
        .stop()
        .catch(() => undefined)
        .finally(() => m.close()),
  };
}

export function useSpeech(hints: string[], online: boolean) {
  const [state, setState] = useState<SpeechState>("off");
  const [progress, setProgress] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState("");
  /** Where the words are worked out right now. */
  const [where, setWhere] = useState<"online" | "device">(online ? "online" : "device");
  /** The microphone is open and words are being kept, though none may be shown yet. */
  const [open, setOpen] = useState(false);
  const listener = useRef<Listener | null>(null);
  const heard = useRef<string[]>([]);
  const turn = useRef(0);

  useEffect(() => {
    if (state !== "listening") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);
  const close = useCallback(() => {
    turn.current++;
    listener.current?.close();
    listener.current = null;
  }, []);
  // Leaving the page always lets go of the microphone.
  useEffect(() => close, [close]);

  const start = useCallback(async () => {
    const mine = ++turn.current;
    const now = () => turn.current === mine;
    heard.current = [];
    setLines([]);
    setLive("");
    setSeconds(0);
    setProblem("");
    setProgress(0);
    setOpen(false);
    setState("loading");
    const hooks: Heard = {
      onOpen: () => now() && setOpen(true),
      onText: (t) => now() && setLive(t),
      onLine: (t) => {
        if (!now()) return;
        heard.current = [...heard.current, t];
        setLines(heard.current);
        setLive("");
      },
      onLost: () => now() && setProblem("Listening stopped. What was heard so far is kept."),
    };
    const here = () => {
      setWhere("device");
      return listenHere(hints, (f) => now() && setProgress(f), hooks);
    };
    try {
      let l: Listener;
      if (online) {
        setWhere("online");
        l = await listenOnline(hints, hooks).catch((err: unknown) => {
          if (!(err instanceof NotOnline)) throw err;
          console.error("[speech] listening on this device instead:", err.message);
          return here();
        });
      } else l = await here();
      if (!now()) return l.close();
      listener.current = l;
      setState("listening");
    } catch (err) {
      if (!now()) return;
      console.error("[speech]", err);
      setProblem(speechProblem(err));
      setState("off");
    }
  }, [hints, online]);
  const pause = useCallback((on: boolean) => {
    listener.current?.mute(on);
    setState(on ? "paused" : "listening");
  }, []);
  /** Stops and hands back everything heard, including the last words still being worked out. */
  const stop = useCallback(async (): Promise<string> => {
    const l = listener.current;
    listener.current = null;
    setState("off");
    await l?.stop();
    turn.current++;
    setLive("");
    return heard.current.join(" ");
  }, []);
  const cancel = useCallback(() => {
    close();
    setState("off");
  }, [close]);
  return { state, open, where, progress, lines, live, seconds, problem, start, pause, stop, cancel };
}
