"use client";

import {
  CALL_PORT,
  type CardPress,
  type CardView,
  type DesktopBridge,
  type FromPage,
  type ToPage,
} from "@dosinex/recall/extension";
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Who else takes part in a live call. The browser extension lends this page the sound of the tab the person opened
 * Recall on, so nothing has to be shared, and shows the answers on a card there. The desktop app answers this page's
 * request for the computer's sound by itself, and shows the same card above every app. Without them nothing here happens.
 */

type Port = {
  postMessage: (m: FromPage) => void;
  disconnect: () => void;
  onMessage: { addListener: (f: (m: ToPage) => void) => void };
  onDisconnect: { addListener: (f: () => void) => void };
};
type Runtime = { connect: (id: string, o: { name: string }) => Port; lastError?: unknown };
/** Browsers show this to a page only when an extension that accepts it is installed. */
const runtime = () => (globalThis as { chrome?: { runtime?: Runtime } }).chrome?.runtime;

/** The extension sleeps when nothing is said for half a minute. */
const STILL = 20_000;
const MOST_WAIT = 5000;
export const desktopApp = () => (globalThis as { recallDesktop?: DesktopBridge }).recallDesktop;

export function useEars(ids: readonly string[], desktop: boolean, onPress: (p: CardPress) => void) {
  /** The site whose tab can be heard. */
  const [tab, setTab] = useState<string | null>(null);
  /** This page is open in the desktop app. */
  const [app, setApp] = useState(false);
  const [tags, setTags] = useState(false);
  const port = useRef<Port | null>(null);
  const answer = useRef<((stream: string | null) => void) | null>(null);
  const shown = useRef<CardView | null>(null);
  const press = useRef(onPress);
  useEffect(() => {
    press.current = onPress;
  }, [onPress]);
  const say = useCallback((m: FromPage) => {
    try {
      port.current?.postMessage(m);
    } catch {
      // It was just closed; the listener for that connects again.
    }
  }, []);

  useEffect(() => {
    const bridge = desktop ? desktopApp() : undefined;
    if (!bridge) return;
    const stop = bridge.on((m) => "press" in m && press.current(m.press));
    port.current = {
      postMessage: bridge.post,
      disconnect: () => bridge.post({ show: null }),
      onMessage: { addListener: () => undefined },
      onDisconnect: { addListener: () => undefined },
    };
    const known = setTimeout(() => {
      setApp(true);
      setTags(bridge.tags === true);
    });
    return () => {
      clearTimeout(known);
      stop();
      port.current?.disconnect();
      port.current = null;
    };
  }, [desktop]);

  const wanted = ids.join();
  useEffect(() => {
    if (desktopApp()) return;
    let over = false;
    let later: ReturnType<typeof setTimeout> | undefined;
    const connect = () => {
      if (over || port.current) return;
      for (const id of wanted.split(",").filter(Boolean)) {
        let p: Port;
        try {
          p = runtime()!.connect(id, { name: CALL_PORT });
        } catch {
          continue;
        }
        let met = false;
        p.onMessage.addListener((m) => {
          if (over || (port.current && port.current !== p)) return;
          if (!met) {
            met = true;
            port.current = p;
            // It was asleep or updated during the call: give it back what it showed.
            if (shown.current) say({ show: shown.current });
          }
          if ("tab" in m) setTab(m.tab);
          else if ("stream" in m) answer.current?.(m.stream);
          else press.current(m.press);
        });
        p.onDisconnect.addListener(() => {
          // Reading it keeps the browser from reporting an extension that is simply not installed.
          void runtime()?.lastError;
          if (port.current !== p) return;
          port.current = null;
          answer.current?.(null);
          setTab(null);
          later = setTimeout(connect, 500);
        });
      }
    };
    connect();
    // It may have been installed, or switched on, in the meantime.
    addEventListener("focus", connect);
    const still = setInterval(() => say({ still: true }), STILL);
    return () => {
      over = true;
      clearTimeout(later);
      clearInterval(still);
      removeEventListener("focus", connect);
      port.current?.disconnect();
      port.current = null;
    };
  }, [say, wanted]);

  /** The sound of that tab, and its picture for screenshots when `see`. */
  const listen = useCallback(
    async (see: boolean): Promise<MediaStream> => {
      const id = await new Promise<string | null>((done) => {
        answer.current = done;
        setTimeout(() => done(null), MOST_WAIT);
        say({ listen: true });
      });
      answer.current = null;
      if (!id) throw new Error("that tab cannot be heard");
      const from = { chromeMediaSource: "tab", chromeMediaSourceId: id };
      return navigator.mediaDevices.getUserMedia({
        audio: { mandatory: from },
        video: see && { mandatory: { ...from, maxWidth: 2560, maxHeight: 1600, maxFrameRate: 3 } },
      } as unknown as MediaStreamConstraints);
    },
    [say],
  );
  const show = useCallback(
    (v: CardView | null) => {
      if (!v && !shown.current) return;
      shown.current = v;
      say({ show: v });
    },
    [say],
  );
  const clear = useCallback((on: boolean) => say({ clear: on }), [say]);
  const front = useCallback(() => say({ front: true }), [say]);
  const keys = useCallback((on: boolean) => say({ keys: on }), [say]);
  return { tab, app, tags, listen, show, clear, front, keys };
}
