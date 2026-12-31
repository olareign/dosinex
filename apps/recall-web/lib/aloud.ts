"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const KEPT = "recall-read-aloud";
/** Each question's natural voice, kept once it has been heard, so saying it again costs nothing more. */
const heard = new Map<string, string>();

/**
 * Reads questions out: in a natural voice when the account has it, in the browser's own voice otherwise. With the
 * natural voice each new question is read by itself, like in a real interview, until the person turns that off.
 */
export function useAloud(
  question: { id: string; text: string },
  natural: boolean,
  seenBefore: boolean,
  /** Once a question read by itself has been heard to its end, such as to start listening. */
  onDone?: () => void,
  /** Read every question by itself, as the desktop app's interviewer does, in the browser's voice when there is no natural one. */
  always = false,
) {
  const [on, setOn] = useState(false);
  const [byItself, setByItself] = useState(false);
  const sound = useRef<HTMLAudioElement | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  /** Moves on with every stop, so a voice still on its way is not played after it. */
  const turn = useRef(0);
  const stop = useCallback(() => {
    turn.current++;
    sound.current?.pause();
    sound.current = null;
    window.speechSynthesis?.cancel();
    setOn(false);
  }, []);
  const browser = useCallback(
    (asked = true) => {
      if (!window.speechSynthesis) return setOn(false);
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(question.text);
      u.lang = "en";
      u.onerror = () => setOn(false);
      u.onend = () => {
        setOn(false);
        if (!asked) done.current?.();
      };
      setOn(true);
      speechSynthesis.speak(u);
    },
    [question.text],
  );
  const play = useCallback(
    async (asked: boolean) => {
      stop();
      if (!natural) return browser(asked);
      const mineNow = turn.current;
      let src = heard.get(question.id);
      if (!src) {
        try {
          const r = await fetch(`/api/voice/question/${encodeURIComponent(question.id)}`);
          // 204: no natural voice now, so the device reads it.
          if (r.status !== 200) return mineNow === turn.current ? browser(asked) : undefined;
          src = URL.createObjectURL(await r.blob());
          heard.set(question.id, src);
        } catch {
          return mineNow === turn.current ? browser(asked) : undefined;
        }
        if (mineNow !== turn.current) return;
      }
      const a = new Audio(src);
      sound.current = a;
      const mine = () => sound.current === a;
      a.onplaying = () => mine() && setOn(true);
      a.onended = () => {
        if (!mine()) return;
        stop();
        if (!asked) done.current?.();
      };
      a.play().catch((err: unknown) => {
        if (!mine()) return;
        sound.current = null;
        // Browsers refuse sound nobody asked for. Then the button is still there.
        if (asked || !(err instanceof DOMException && err.name === "NotAllowedError")) browser(asked);
      });
    },
    [browser, natural, question.id, stop],
  );

  useEffect(() => {
    const wanted = always || (natural && localStorage.getItem(KEPT) !== "off");
    // A moment's wait, so passing over a question does not start its voice.
    const t = setTimeout(() => {
      setByItself(wanted);
      if (wanted && !seenBefore) void play(false);
    }, 250);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [always, natural, play, seenBefore, stop]);
  const keep = useCallback(
    (yes: boolean) => {
      localStorage.setItem(KEPT, yes ? "on" : "off");
      setByItself(yes);
      if (!yes) stop();
    },
    [stop],
  );
  return {
    on,
    byItself,
    play: () => void play(true),
    /** Reads it again and, once heard, moves on as if it had been read by itself. */
    again: () => void play(false),
    stop,
    keep,
  };
}
