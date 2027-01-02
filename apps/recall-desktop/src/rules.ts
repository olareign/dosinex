import type { CardPlace } from "../../recall-extension/src/store";

/* What the app decides without Electron, so it can be tested on its own. */

export type Box = { x: number; y: number; width: number; height: number };
export type Size = { w: number; h: number };
/** The card's own width, with the room its shadowless edge needs around it. */
export const CARD_WIDTH = 884;
/** The small window that starts a call. */
export const QUICK_WIDTH = 400;
const MOST = 960;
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

/** Where the app opens once someone is signed in: one card, to start a call or to practise. */
export const START = "/start";
/** Added to the app's requests, so Recall's pages leave out the website's menu (apps/recall-web/lib/app-mode.ts). */
export const APP_MARK = "DosinexRecallApp";
/**
 * The pages the app keeps in its own window: starting a call, practice and signing in. Everything else on Recall, such
 * as the dashboard, memory, past calls and the plan, opens in the person's browser.
 */
export function inApp(path: string): boolean {
  const top = `/${path.split(/[?#]/)[0]!.split("/")[1] ?? ""}`;
  // "/workspace": where the website sends the hidden page after a call ends. It is never shown.
  return ["/start", "/live", "/practice", "/sign-in", "/sign-up", "/desktop", "/quick", "/workspace"].includes(top);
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
  return onScreen({ ...b, height, y: low ? b.y + b.height - height : b.y }, area);
}
/** The size the person dragged it to, within reason and on the screen. */
export const shaped = (b: Box, { w, h }: Size, area: Box): Box =>
  onScreen(
    { ...b, width: within(w, 300, Math.min(1400, area.width)), height: within(h, 300, Math.min(900, area.height)) },
    area,
  );
export const cornerOf = (b: Box, { x, y }: Pick<CardPlace, "x" | "y">, area: Box): Box =>
  onScreen({ ...b, x: area.x + (area.width - b.width) * x, y: area.y + (area.height - b.height) * y }, area);
/** In the middle near the top, and it keeps the place it was moved to when it grows. */
export function quickAt(tall: number, area: Box, now?: Box): Box {
  const height = within(tall, LEAST, area.height - 24);
  const at = now ?? { x: area.x + (area.width - QUICK_WIDTH) / 2, y: area.y + 72 };
  return onScreen({ x: at.x, y: at.y, width: QUICK_WIDTH, height }, area);
}

/**
 * `size`: the size they gave the card; without one it fits its answer. `quick`: the shortcut works in every app.
 * `told`: they know closing the window leaves Recall ready. `behind`: it restarts for a new version with no window open.
 * `ready`: they have been asked for the microphone and the sound of calls.
 */
export type Kept = {
  place: CardPlace;
  at: { x: number; y: number } | null;
  size: Size | null;
  quick: boolean;
  told: boolean;
  behind: boolean;
  ready: boolean;
  /** Where they dragged the corner alert, from the card's lower right corner. Null: the usual place. */
  toast: { dx: number; dy: number } | null;
  /** Light or dark, as the person last chose on a window of the app. Null: as the computer is set. */
  theme: "light" | "dark" | null;
};
/** Reads what an older version or a damaged file left, piece by piece. */
export function readKept(found: unknown): Kept {
  const k = (typeof found === "object" && found !== null ? found : {}) as {
    [K in keyof Kept]?: Partial<Kept[K]> | null;
  };
  const all = (...n: unknown[]) => n.every(Number.isFinite);
  return {
    place: all(k.place?.x, k.place?.y, k.place?.solid) ? (k.place as CardPlace) : { x: 1, y: 1, solid: 100 },
    at: all(k.at?.x, k.at?.y) ? (k.at as { x: number; y: number }) : null,
    size: all(k.size?.w, k.size?.h) ? (k.size as Size) : null,
    quick: k.quick !== false,
    told: k.told === true,
    behind: k.behind === true,
    ready: k.ready === true,
    toast: all(k.toast?.dx, k.toast?.dy) ? (k.toast as { dx: number; dy: number }) : null,
    theme: (k.theme as unknown) === "light" || (k.theme as unknown) === "dark" ? (k.theme as unknown as "light" | "dark") : null,
  };
}

/**
 * The corner alert: the time left on the pass and how the connection stands, shown while the tag is up instead of on
 * the card. `back`: listening came back a moment ago. Null: nothing to say.
 */
export type Toast = {
  tone: "warn" | "bad" | "ok";
  mark: "clock" | "alert" | "spin" | "ok";
  text: string;
  act: "buy" | "again" | null;
};
export function toastFor(v: { left: number | null; broken: boolean; lost: boolean }, back: boolean): Toast | null {
  if (v.lost) return { tone: "bad", mark: "alert", text: "Can\u2019t connect", act: "again" };
  if (v.broken) return { tone: "warn", mark: "spin", text: "Reconnecting\u2026", act: null };
  if (back) return { tone: "ok", mark: "ok", text: "Connected", act: null };
  if (v.left === null || v.left > 1800) return null;
  if (v.left <= 0) return { tone: "bad", mark: "alert", text: "Pass used up", act: "buy" };
  const s = Math.floor(v.left);
  const text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left`;
  return { tone: v.left <= 600 ? "bad" : "warn", mark: "clock", text, act: "buy" };
}
/** The alert's place: beside the card's lower right corner, where they last put it, and always on the screen. */
export function toastAt(card: Box, width: number, at: { dx: number; dy: number } | null, area: Box): Box {
  const from = at ?? { dx: -width - 12, dy: 6 };
  return onScreen({ x: card.x + card.width + from.dx, y: card.y + card.height + from.dy, width, height: 56 }, area);
}
