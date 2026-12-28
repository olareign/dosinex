import type { Hear } from "./call";

/**
 * The call opened by a press a moment ago, and how it is heard. Only that one starts listening by itself, never one
 * that is revisited. A browser only shares a screen right after a press, so the share is taken on the page with the
 * button and handed over here.
 */
type Opened = { id: string; hear: Hear; screen?: MediaStream | undefined };
let opened: Opened | null = null;
export const justOpened = (o: Opened) => {
  opened = o;
};
/** Looks without taking, so the first picture of the page already says it is starting. */
export const isJustOpened = (id: string) => opened?.id === id;
export const takeOpened = (id: string): Opened | null => {
  if (opened?.id !== id) return null;
  const mine = opened;
  opened = null;
  return mine;
};
