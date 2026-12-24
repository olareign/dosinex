"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const KEPT = "recall-read-aloud";

/**
 * Reads questions out: in a natural voice when the account has it, in the browser's own voice otherwise. With the
 * natural voice each new question is read by itself, like in a real interview, until the person turns that off.
 */
export function useAloud(question: { id: string; text: string }, natural: boolean, seenBefore: boolean) {
  const [on, setOn] = useState(false);
  const [byItself, setByItself] = useState(false);
  const sound = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    sound.current?.pause();
    sound.current = null;
    window.speechSynthesis?.cancel();
    setOn(false);
  }, []);
  const browser = useCallback(() => {
    if (!window.speechSynthesis) return setOn(false);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(question.text);
    u.lang = "en";
    u.onend = u.onerror = () => setOn(false);
    setOn(true);
    speechSynthesis.speak(u);
  }, [question.text]);
  const play = useCallback(
    (asked: boolean) => {
      stop();
      if (!natural) return browser();
      const a = new Audio(`/api/voice/question/${encodeURIComponent(question.id)}`);
      sound.current = a;
      const mine = () => sound.current === a;
      a.onplaying = () => mine() && setOn(true);
      a.onended = () => mine() && stop();
      a.play().catch((err: unknown) => {
        if (!mine()) return;
        sound.current = null;
        // Browsers refuse sound nobody asked for. Then the button is still there.
        if (asked || !(err instanceof DOMException && err.name === "NotAllowedError")) browser();
      });
    },
    [browser, natural, question.id, stop],
  );

  useEffect(() => {
    const wanted = natural && localStorage.getItem(KEPT) !== "off";
    // A moment's wait, so passing over a question does not start its voice.
    const t = setTimeout(() => {
      setByItself(wanted);
      if (wanted && !seenBefore) play(false);
    }, 250);
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [natural, play, seenBefore, stop]);
  const keep = useCallback(
    (yes: boolean) => {
      localStorage.setItem(KEPT, yes ? "on" : "off");
      setByItself(yes);
      if (!yes) stop();
    },
    [stop],
  );
  return { on, byItself, play: () => play(true), stop, keep };
}
