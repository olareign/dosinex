"use client";

import type { Speed } from "@dosinex/recall";

import type {
  CardPress,
  CardView,
  DesktopBridge,
  FromPage,
  WorkspaceRequest,
  WorkspaceReply,
} from "@dosinex/recall/extension";
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * The desktop app's part in a live call. It answers this page's request for the computer's sound by itself, and shows
 * the answers on a card above every app. In a browser nothing here happens.
 */

export const desktopApp = () => (globalThis as { recallDesktop?: DesktopBridge }).recallDesktop;

type Hears = {
  /** `sure`: the person has already been asked, on the card. */
  press: (p: CardPress, sure: boolean) => void;
  /** They pressed Start in the app's small window, so listening begins without another press. */
  start: () => void;
  /** They chose another language for the code on the card. */
  language: (name: string) => void;
  /** They typed a question on the card. */
  typed: (question: string) => void;
  /** They picked another speed on the card. */
  speed: (to: Speed) => void;
  /** They picked or typed a field of work on the card. */
  field: (to: string) => void;
  workspace: (request: WorkspaceRequest) => void;
};
export function useEars(desktop: boolean, hears: Hears) {
  /** This page is open in the desktop app. */
  const [app, setApp] = useState(false);
  /** It can listen again by itself, and its card has a button for it. */
  const [again, setAgain] = useState(false);
  const bridge = useRef<DesktopBridge | undefined>(undefined);
  const shown = useRef<CardView | null>(null);
  const latest = useRef(hears);
  useEffect(() => {
    latest.current = hears;
  });
  const say = useCallback((m: FromPage) => bridge.current?.post(m), []);

  useEffect(() => {
    const b = desktop ? desktopApp() : undefined;
    if (!b) return;
    bridge.current = b;
    const stop = b.on((m) => {
      if ("press" in m) latest.current.press(m.press, m.sure === true);
      else if ("language" in m) latest.current.language(m.language);
      else if ("typed" in m) latest.current.typed(m.typed);
      else if ("speed" in m) latest.current.speed(m.speed);
      else if ("field" in m) latest.current.field(m.field);
      else if ("workspace" in m) latest.current.workspace(m.workspace);
      else if ("start" in m) latest.current.start();
    });
    const known = setTimeout(() => {
      setApp(true);
      setAgain(b.again === true);
    });
    return () => {
      clearTimeout(known);
      stop();
      b.post({ show: null });
      bridge.current = undefined;
    };
  }, [desktop]);

  const show = useCallback(
    (v: CardView | null) => {
      if (!v && !shown.current) return;
      shown.current = v;
      say({ show: v });
    },
    [say],
  );
  /** How loud it is, so the card's bars move with the real sound. Silence is said once. */
  const wasLoud = useRef(false);
  const sound = useCallback(
    (heard: number) => {
      if (!heard && !wasLoud.current) return;
      wasLoud.current = heard > 0;
      say({ heard });
    },
    [say],
  );
  const clear = useCallback((on: boolean) => say({ clear: on }), [say]);
  const front = useCallback(() => say({ front: true }), [say]);
  const keys = useCallback((on: boolean) => say({ keys: on }), [say]);
  /** How the call stands, for the app: whether to come to the front, or to stay out of the way. */
  const tell = useCallback((call: "ready" | "stuck" | "ended") => say({ call }), [say]);
  /** Asks the app for the computer's sound again, without a press. */
  const listen = useCallback(() => say({ listen: true }), [say]);
  const workspaceReply = useCallback((workspace: WorkspaceReply) => say({ workspace }), [say]);
  return { app, again, show, sound, clear, front, keys, tell, listen, workspaceReply };
}
