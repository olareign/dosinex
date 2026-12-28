"use client";

import type { Call } from "@dosinex/recall";
import { useSyncExternalStore } from "react";
import { canShare, type Hear, rememberSpeaker, shareCall, wasOnSpeaker } from "./call";
import { desktopApp } from "./ears";
import { justOpened } from "./opened";

export const BY_STARTING =
  "By starting, you confirm that notes and AI help are allowed on this call. The words are kept for you until you delete them. The sound is never kept.";
const never = () => () => undefined;

/** How a call will be heard on this device, and the one press that starts it. */
export function useBegin({ voice, see }: { voice: boolean; see: boolean }) {
  /** Nobody is asked anything: a phone has only its microphone, and the desktop app hears the computer by itself. */
  const asks = useSyncExternalStore(
    never,
    () => voice && canShare() && !desktopApp(),
    () => false,
  );
  const speaker = useSyncExternalStore(never, wasOnSpeaker, () => false);
  /**
   * `open` makes the call on the server. False when nothing was shared. The browser's own question comes first, because
   * it may only be asked straight after a press.
   */
  const begin = async <T extends Pick<Call, "id">>(
    how: Hear,
    open: () => Promise<T | null>,
  ): Promise<T | null | "not shared"> => {
    let screen: MediaStream | undefined;
    if (how === "share" && asks) {
      try {
        screen = await shareCall(see);
      } catch (err) {
        console.error("[call] not shared:", err instanceof Error ? err.name : "unknown");
        return "not shared";
      }
    }
    if (how === "mic" && asks) rememberSpeaker(true);
    const call = await open().catch(() => null);
    if (call) justOpened({ id: call.id, hear: how, screen });
    else screen?.getTracks().forEach((t) => t.stop());
    return call;
  };
  const usual: Hear = !voice || (asks && speaker) || (!asks && !desktopApp()) ? "mic" : "share";
  return { asks, usual, begin };
}
export const NOT_SHARED =
  "Nothing was shared, so the call has not started. Press Start call and pick the tab or screen with your call.";
