"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type Heard, type Listener, listenOnline, NotOnline, terms } from "./listen";

/*
 * Turning speech into words. Online when the account has it: it starts at once and copes far better with accents. On
 * the person's own device otherwise (the demo, or when the service is away): then the sound never leaves the browser,
 * and only the engine and its language files are downloaded, once.
 */

type Engine = typeof import("@moonshine-ai/moonshine-wasm");
let engine: Promise<Engine> | undefined;
/** One listener has one set of words and one sound, so they share a name. */
const ID = "recall";
const MOST_LAST = 8000;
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
  /** Where the sound comes from. The browser's own microphone takes out what the speakers play. */
  open: () => Promise<MediaStream> = () => navigator.mediaDevices.getUserMedia({ audio: true }),
): Promise<Listener> {
  // Ask for the microphone first, so nobody waits for a download only to be refused.
  (await open()).getTracks().forEach((t) => t.stop());
  const { SttWorkerHost, ModelArch } = await loadEngine();
  // In a worker of its own. The library's own microphone helper works the words out on the page, which then stands still:
  // on an ordinary laptop a video recorded meanwhile had one picture a second.
  const engine = new SttWorkerHost(`${location.origin}/speech/`);
  let media: MediaStream | null = null;
  let sound: AudioContext | null = null;
  let node: AudioWorkletNode | null = null;
  let muted = false;
  let over = false;
  const release = () => {
    media?.getTracks().forEach((t) => t.stop());
    media = null;
    if (sound && sound.state !== "closed") void sound.close();
  };
  const close = () => {
    over = true;
    release();
    engine.close();
  };
  try {
    engine.onProgress = (_, loaded, total) => total && onProgress(Math.min(1, loaded / total));
    const names = terms(hints).filter((h) => !h.includes(","));
    await engine.loadTranscriber({
      transcriberId: ID,
      // Measured on 23 Dec 2026: the smaller model is clearly worse on Nigerian and Indian accents, and the bigger one
      // is no better for twice the download.
      modelArch: ModelArch.SmallStreaming,
      source: { kind: "catalog", language: "en" },
      ...(names.length && { options: { keyterms: names.join(",") } }),
    });
    await engine.createStream(ID, ID);
    engine.setListener(ID, {
      onLineTextChanged: (e) => over || heard.onText(e.line.text),
      onLineCompleted: (e) => over || (e.line.text.trim() && heard.onLine(e.line.text.trim())),
      onError: (e) => {
        if (over) return;
        console.error("[speech]", e.error.name);
        heard.onLost();
      },
    });
    await engine.start(ID);
    media = await open();
    sound = new AudioContext();
    await sound.audioWorklet.addModule("/mic.js");
    node = new AudioWorkletNode(sound, "mic", { numberOfOutputs: 0 });
    node.port.onmessage = (e: MessageEvent<Int16Array | "flushed">) => {
      if (over || muted || e.data === "flushed") return;
      engine.addAudio(
        ID,
        Float32Array.from(e.data, (v) => v / 32768),
        16_000,
      );
    };
    sound.createMediaStreamSource(media).connect(node);
    // Started long after the press that asked for it, so some browsers leave it waiting.
    void sound.resume();
  } catch (err) {
    close();
    throw err;
  }
  return {
    mute: (on) => (muted = on),
    stop: async () => {
      // The last tenth of a second is still in the microphone's hands.
      node?.port.postMessage("flush");
      await new Promise((r) => setTimeout(r, 60));
      release();
      // A slow device may still be working out the last sentence. What was heard so far is kept either way.
      await Promise.race([engine.stop(ID).catch(() => undefined), new Promise((r) => setTimeout(r, MOST_LAST))]);
      close();
    },
    close,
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
    // In the middle of an answer: what was heard stays, and this device goes on from there.
    hooks.onAway = () => {
      if (!now()) return;
      listener.current = null;
      setState("loading");
      here().then(
        (l) => {
          if (!now()) return l.close();
          listener.current = l;
          setState("listening");
        },
        (err: unknown) => {
          console.error("[speech]", err instanceof Error ? err.name : "unknown");
          if (now()) hooks.onLost();
        },
      );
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
