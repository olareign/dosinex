import type { CardPlace } from "../../recall-extension/src/store";

/* What the app decides without Electron, so it can be tested on its own. */

export type Box = { x: number; y: number; width: number; height: number };
/** The card's own width, with the room its shadowless edge needs around it. */
export const CARD_WIDTH = 404;
/** The small window that starts a call. */
export const QUICK_WIDTH = 400;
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
/** In the middle near the top, and it keeps the place it was moved to when it grows. */
export function quickAt(tall: number, area: Box, now?: Box): Box {
  const height = within(tall, LEAST, area.height - 24);
  const at = now ?? { x: area.x + (area.width - QUICK_WIDTH) / 2, y: area.y + 72 };
  return onScreen({ x: at.x, y: at.y, width: QUICK_WIDTH, height }, area);
}

/** `quick`: the shortcut works in every app. `told`: they know closing the window leaves Recall ready. */
export type Kept = { place: CardPlace; at: { x: number; y: number } | null; quick: boolean; told: boolean };
/** Reads what an older version or a damaged file left, piece by piece. */
export function readKept(found: unknown): Kept {
  const k = (typeof found === "object" && found !== null ? found : {}) as {
    [K in keyof Kept]?: Partial<Kept[K]> | null;
  };
  const all = (...n: unknown[]) => n.every(Number.isFinite);
  return {
    place: all(k.place?.x, k.place?.y, k.place?.solid) ? (k.place as CardPlace) : { x: 1, y: 1, solid: 70 },
    at: all(k.at?.x, k.at?.y) ? (k.at as { x: number; y: number }) : null,
    quick: k.quick !== false,
    told: k.told === true,
  };
}
