"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Turning speech into words on the person's own device. The sound never leaves the browser: only the engine and its
 * language files are downloaded, once, and kept by the browser.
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

export function useSpeech(hints: string[]) {
  const [state, setState] = useState<SpeechState>("off");
  const [progress, setProgress] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  const [live, setLive] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState("");
  const mic = useRef<Mic | null>(null);
  const heard = useRef<string[]>([]);
  const turn = useRef(0);

  useEffect(() => {
    if (state !== "listening") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);
  const close = useCallback(() => {
    turn.current++;
    const m = mic.current;
    mic.current = null;
    if (m)
      void m
        .stop()
        .catch(() => undefined)
        .finally(() => m.close());
  }, []);
  // Leaving the page always lets go of the microphone.
  useEffect(() => close, [close]);

  const start = useCallback(async () => {
    const mine = ++turn.current;
    heard.current = [];
    setLines([]);
    setLive("");
    setSeconds(0);
    setProblem("");
    setProgress(0);
    setState("loading");
    let m: Mic | null = null;
    try {
      // Ask for the microphone first, so nobody waits for a download only to be refused.
      (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
      const { MicTranscriber, ModelArch } = await loadEngine();
      m = new MicTranscriber()
        // Measured on 23 Dec 2026: the smaller model is clearly worse on Nigerian and Indian accents, and the bigger one
        // is no better for twice the download.
        .modelArch(ModelArch.SmallStreaming)
        .onProgress((f) => turn.current === mine && Number.isFinite(f) && setProgress(f))
        .onText((t) => turn.current === mine && setLive(t))
        .onLine((l) => {
          if (turn.current !== mine || !l.text.trim()) return;
          heard.current = [...heard.current, l.text.trim()];
          setLines(heard.current);
          setLive("");
        })
        .onError((err) => {
          if (turn.current !== mine) return;
          console.error("[speech]", err.name);
          setProblem("Listening stopped. What was heard so far is kept.");
        });
      await m.load();
      if (hints.length) m.setKeyterms(hints);
      if (turn.current !== mine) return m.close();
      await m.start();
      if (turn.current !== mine) return void m.stop().finally(() => m?.close());
      mic.current = m;
      setState("listening");
    } catch (err) {
      m?.close();
      if (turn.current !== mine) return;
      console.error("[speech]", err);
      setProblem(speechProblem(err));
      setState("off");
    }
  }, [hints]);
  const pause = useCallback((on: boolean) => {
    mic.current?.mute(on);
    setState(on ? "paused" : "listening");
  }, []);
  /** Stops and hands back everything heard, including the last words still being worked out. */
  const stop = useCallback(async (): Promise<string> => {
    const m = mic.current;
    mic.current = null;
    setState("off");
    if (m) {
      await m.stop().catch(() => undefined);
      m.close();
    }
    turn.current++;
    setLive("");
    return heard.current.join(" ");
  }, []);
  const cancel = useCallback(() => {
    close();
    setState("off");
  }, [close]);
  return { state, progress, lines, live, seconds, problem, start, pause, stop, cancel };
}
