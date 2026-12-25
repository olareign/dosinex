"use client";

import type { Picture } from "@dosinex/recall";
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * One press takes a picture of the screen and hands it on. The browser asks once which screen to look at, then the same
 * one is used for the whole call. Between presses nothing is read from it, and nothing is kept.
 */

export type Snap = { picture: Picture; thumb: string };

/** Sharp enough for small code, and small enough to send in a moment. */
const LONGEST = 1920;
const TYPE = "image/jpeg";
/** Some way below what the server takes. */
const HEAVIEST = 2_400_000;

function drawn(from: CanvasImageSource, w: number, h: number, longest: number, quality: number): string {
  const by = Math.min(1, longest / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * by));
  c.height = Math.max(1, Math.round(h * by));
  c.getContext("2d")!.drawImage(from, 0, 0, c.width, c.height);
  return c.toDataURL(TYPE, quality);
}
function snapOf(from: CanvasImageSource, w: number, h: number): Snap {
  if (!w || !h) throw new Error("nothing to see yet");
  let whole = drawn(from, w, h, LONGEST, 0.86);
  for (const [longest, quality] of [
    [LONGEST, 0.6],
    [1280, 0.6],
  ] as const)
    if (whole.length > HEAVIEST) whole = drawn(from, w, h, longest, quality);
  return {
    picture: { type: TYPE, data: whole.slice(whole.indexOf(",") + 1) },
    thumb: drawn(from, w, h, 560, 0.75),
  };
}
/** A photo or a picture the person chose. */
export async function snapFile(file: Blob): Promise<Snap> {
  const b = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    return snapOf(b, b.width, b.height);
  } finally {
    b.close();
  }
}

export const canSee = () =>
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";
const SEEN: Record<string, string> = {
  browser: "the tab you shared",
  window: "the window you shared",
  monitor: "your whole screen",
};
type Focus = { setFocusBehavior?: (b: "no-focus-change") => void };

export function useScreen() {
  /** What a press takes a picture of, in words. Empty until a screen was chosen. */
  const [what, setWhat] = useState("");
  const video = useRef<HTMLVideoElement | null>(null);
  /** Only a screen chosen here is let go here: the call's own sound may hang on the other kind. */
  const own = useRef<MediaStream | null>(null);

  const close = useCallback(() => {
    own.current?.getTracks().forEach((t) => t.stop());
    own.current = null;
    if (video.current) video.current.srcObject = null;
    video.current = null;
    setWhat("");
  }, []);
  useEffect(() => close, [close]);

  /** Looks at a screen that is already shared for the call. */
  const adopt = useCallback((s: MediaStream) => {
    const [track] = s.getVideoTracks();
    if (!track) return;
    // A picture that keeps playing always holds the newest frame, also when nothing on the screen moves.
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.srcObject = new MediaStream([track]);
    void v.play().catch(() => undefined);
    video.current = v;
    setWhat(SEEN[track.getSettings().displaySurface ?? ""] ?? "the screen you shared");
    track.addEventListener("ended", () => {
      if (video.current !== v) return;
      video.current = null;
      own.current = null;
      setWhat("");
    });
  }, []);

  /** Asks which tab, window or screen to look at. Has to start from a press. */
  const choose = useCallback(async () => {
    const Controller = (window as unknown as { CaptureController?: new () => Focus }).CaptureController;
    const controller = Controller && new Controller();
    try {
      // Stay here: the answer shows on this page.
      controller?.setFocusBehavior?.("no-focus-change");
    } catch {
      // Some browsers only take this once a tab or window was picked. Moving there is no harm.
    }
    const s = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { ideal: 2560 }, height: { ideal: 1600 }, frameRate: 3 },
      audio: false,
      selfBrowserSurface: "exclude",
      surfaceSwitching: "include",
      monitorTypeSurfaces: "include",
      ...(controller && { controller }),
    } as DisplayMediaStreamOptions);
    close();
    own.current = s;
    adopt(s);
  }, [adopt, close]);

  const snap = useCallback(async (): Promise<Snap> => {
    // Sharing that has stopped leaves its last picture behind, which must never be sent as if it were new.
    const shared = video.current?.srcObject as MediaStream | null | undefined;
    const fresh = shared?.getVideoTracks()[0]?.readyState !== "live";
    if (fresh) await choose();
    // The browser's own picker is still closing, and would be in the picture.
    if (fresh) await new Promise((r) => setTimeout(r, 500));
    // The first picture takes most of a second on a quick computer, and far longer on a busy one.
    for (let i = 0; i < 160 && !video.current?.videoWidth; i++) await new Promise((r) => setTimeout(r, 50));
    const v = video.current;
    if (!v) throw new Error("the screen is no longer shared");
    return snapOf(v, v.videoWidth, v.videoHeight);
  }, [choose]);

  return { what, adopt, choose, snap, close };
}
