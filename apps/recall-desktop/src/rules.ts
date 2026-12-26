import type { CardPlace } from "../../recall-extension/src/store";

/* What the app decides without Electron, so it can be tested on its own. */

export type Box = { x: number; y: number; width: number; height: number };
/** The card's own width, with the room its shadowless edge needs around it. */
export const CARD_WIDTH = 404;
const MOST = 564;
const LEAST = 60;

/** Recall stays in the app. Everything else, Dosinex too, opens in the person's own browser, or not at all. */
export function whereTo(address: string, recall: string): "here" | "browser" | "nowhere" {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "nowhere";
  }
  if (url.origin === recall) return "here";
  return url.protocol === "https:" ? "browser" : "nowhere";
}

/**
 * Whether this computer is known to leave a window out of a shared screen when asked. From macOS 15 many apps capture it
 * anyway, and the ways before that are only known from what Apple and Microsoft write. Nothing is here until it was
 * tried with real screen sharing (docs/recall-desktop.md).
 */
const TRIED: readonly { platform: string; major: number }[] = [];
export const keepsOut = (platform: string, version: string, tried = TRIED): boolean =>
  tried.some((t) => t.platform === platform && t.major === Number.parseInt(version, 10));

const within = (n: number, low: number, high: number) => Math.round(Math.min(Math.max(n, low), Math.max(low, high)));
/** Keeps the whole card on a screen, such as after a second screen was unplugged. */
export const onScreen = (b: Box, area: Box): Box => ({
  ...b,
  x: within(b.x, area.x, area.x + area.width - b.width),
  y: within(b.y, area.y, area.y + area.height - b.height),
});
/** A longer answer makes the card taller. In the lower half of a screen it grows upwards. */
export function sized(b: Box, cardHeight: number, area: Box): Box {
  const height = within(cardHeight + 24, LEAST, Math.min(MOST, area.height));
  const low = b.y + b.height / 2 > area.y + area.height / 2;
  return onScreen({ ...b, width: CARD_WIDTH, height, y: low ? b.y + b.height - height : b.y }, area);
}
export const cornerOf = (b: Box, { x, y }: Pick<CardPlace, "x" | "y">, area: Box): Box =>
  onScreen({ ...b, x: area.x + (area.width - b.width) * x, y: area.y + (area.height - b.height) * y }, area);
