"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

/* Shortcuts on a call. A web page only hears keys while it, or its floating window, is in front. */

export const CALL_KEYS = [
  { does: "shot", code: "KeyS", key: "S", text: "Screenshot, sent straight away" },
  { does: "help", code: "KeyA", key: "A", text: "Help me now" },
  { does: "pause", code: "KeyP", key: "P", text: "Pause or carry on" },
  { does: "float", code: "KeyW", key: "W", text: "Open or close the floating window" },
  { does: "copy", code: "KeyC", key: "C", text: "Copy the latest answer" },
] as const;
export type CallKey = (typeof CALL_KEYS)[number]["does"];

/** For the download page: everything the desktop app hears while the person is in another app. */
export const APP_KEYS = [
  { key: "X", text: "Start a call. During a call: end it" },
  { key: "S", text: "Take a screenshot and get the answer" },
  { key: "A", text: "Help me now" },
  { key: "W", text: "Open or close the cue card" },
  { key: "V", text: "Show the cue card to others, or keep it to yourself" },
  { key: "P", text: "Pause or carry on" },
] as const;

type Pressed = Pick<KeyboardEvent, "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "repeat" | "code">;
/** What a press asks for. Goes by where the key is: on a Mac, Option changes the letter it types. */
export function keyOf(e: Pressed): CallKey | null {
  // Alt Gr arrives as Ctrl and Alt together, and types letters people need.
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return null;
  return CALL_KEYS.find((k) => k.code === e.code)?.does ?? null;
}
export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

const PLACE = "recall-call-keys";
const told = new Set<() => void>();
const wanted = () => {
  try {
    return localStorage.getItem(PLACE) !== "off";
  } catch {
    return true;
  }
};
const watch = (f: () => void) => {
  told.add(f);
  return () => void told.delete(f);
};
/** Whether this person wants them, kept on this device. */
export function useKeysWanted() {
  const on = useSyncExternalStore(watch, wanted, () => true);
  const set = useCallback((to: boolean) => {
    try {
      localStorage.setItem(PLACE, to ? "on" : "off");
    } catch {
      // Then it lasts for this visit's default.
    }
    told.forEach((f) => f());
  }, []);
  return [on, set] as const;
}

export function useCallKeys(on: boolean, floating: Window | null, press: (key: CallKey) => void) {
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  }, [press]);
  useEffect(() => {
    if (!on) return;
    const hear = (e: KeyboardEvent) => {
      const key = keyOf(e);
      if (!key) return;
      e.preventDefault();
      latest.current(key);
    };
    const all = [window, ...(floating ? [floating] : [])];
    all.forEach((w) => w.addEventListener("keydown", hear));
    return () => all.forEach((w) => w.removeEventListener("keydown", hear));
  }, [on, floating]);
}
