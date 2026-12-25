"use client";

import { useEffect } from "react";

const NAP = 4 * 60_000;
const EVERY = 9 * 60_000;

/** Keeps the server awake while Recall is being looked at, and wakes it the moment someone comes back to it. */
export function Awake() {
  useEffect(() => {
    let last = 0;
    const wake = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < NAP) return;
      last = Date.now();
      // Nobody waits for the answer.
      fetch("/api/awake", { cache: "no-store" }).catch(() => undefined);
    };
    wake();
    document.addEventListener("visibilitychange", wake);
    const t = setInterval(wake, EVERY);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      clearInterval(t);
    };
  }, []);
  return null;
}
