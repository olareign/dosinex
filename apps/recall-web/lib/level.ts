import { NO_SPEAKER } from "./listen";

/** Quieter than this is the room, and louder than that is full height. In decibels below the loudest a sound can be. */
const QUIET = -50;
const FULL = -12;

/** How loud a tenth of a second of 16-bit sound is, from 0 (the room) to 1, in the even steps an ear hears. */
export function level(piece: Int16Array): number {
  if (!piece.length) return 0;
  let sum = 0;
  for (const v of piece) sum += v * v;
  const db = 20 * Math.log10(Math.sqrt(sum / piece.length) / 32768 || 1e-6);
  return Math.round(Math.min(1, Math.max(0, (db - QUIET) / (FULL - QUIET))) * 100) / 100;
}

export type Meter = { mute: (on: boolean) => void; close: () => void };
/**
 * Measures a sound ten times a second. It only reads the sound: nothing is kept, sent or played. It has a copy of its
 * own, because a listener may let go of the sound and open it again.
 */
export function meter(from: MediaStream, onLevel: (level: number) => void): Meter {
  const media = new MediaStream(from.getAudioTracks().map((t) => t.clone()));
  const sound = new AudioContext(NO_SPEAKER);
  let muted = false;
  let over = false;
  sound.audioWorklet
    .addModule("/mic.js")
    .then(() => {
      if (over) return;
      const node = new AudioWorkletNode(sound, "mic", { numberOfOutputs: 0 });
      node.port.onmessage = (e: MessageEvent<Int16Array | "flushed">) => {
        if (!muted && !over && e.data !== "flushed") onLevel(level(e.data));
      };
      sound.createMediaStreamSource(media).connect(node);
      return sound.resume();
    })
    // Without it the bars lie still. Listening does not depend on this.
    .catch((err: unknown) =>
      console.warn("[call] no measure of the sound:", err instanceof Error ? err.name : "unknown"),
    );
  return {
    mute: (on) => {
      muted = on;
      if (on) onLevel(0);
    },
    close: () => {
      if (over) return;
      over = true;
      media.getTracks().forEach((t) => t.stop());
      void sound.close();
    },
  };
}
