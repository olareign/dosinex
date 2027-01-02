import type { CardPlace } from "../../recall-extension/src/store";

/* What the app decides without Electron, so it can be tested on its own. */

export type Box = { x: number; y: number; width: number; height: number };
export type Size = { w: number; h: number };
/** The card's own width, with the room its shadowless edge needs around it. */
export const CARD_WIDTH = 884;
/** As tall as it opens: the part for answers is always 280, as drawn, and longer answers scroll inside it. */
export const CARD_HEIGHT = 423;
/** The narrowest its row of buttons still fits. */
const NARROWEST = 784;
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
    {
      ...b,
      width: within(w, NARROWEST, Math.min(1400, area.width)),
      height: within(h, 320, Math.min(900, area.height)),
    },
    area,
  );
export const cornerOf = (b: Box, { x, y }: Pick<CardPlace, "x" | "y">, area: Box): Box =>
  onScreen({ ...b, x: area.x + (area.width - b.width) * x, y: area.y + (area.height - b.height) * y }, area);
/** What a panel needs: how far in from the card's left edge it starts, and its size. */
export type PanelSize = { x: number; w: number; h: number };
export type PanelSide = "below" | "above";
/** The clear edge both windows have around what is drawn, and the space between the card and a panel. */
const EDGE = 12;
const GAP = 10;
/**
 * Where a panel goes: in a window of its own, below the card, or above it when there is no room below. The card's size
 * never changes. When neither side has room, the card slides just far enough (`card`), and goes back when the panel
 * closes. Only on a screen too low for both is the panel shorter than it asked for (`most`), and it scrolls inside.
 * `slide`: false while the person is moving the card, which must stay under their hand.
 */
export function panelAt(
  card: Box,
  p: PanelSize,
  area: Box,
  now: PanelSide = "below",
  slide = true,
): { box: Box; card: Box; side: PanelSide; most: number } {
  const bottom = area.y + area.height;
  const under = (c: Box) => bottom - (c.y + c.height - EDGE + GAP) - EDGE;
  const over = (c: Box) => c.y + EDGE - GAP - area.y - EDGE;
  const room = { below: under(card), above: over(card) };
  const other: PanelSide = now === "below" ? "above" : "below";
  let side: PanelSide =
    room[now] >= p.h ? now : room[other] >= p.h ? other : room.below >= room.above ? "below" : "above";
  let at = card;
  if (slide && room[side] < p.h) {
    side = "below";
    at = { ...card, y: Math.round(Math.max(area.y, card.y - (p.h - room.below))) };
  }
  const most = Math.max(120, Math.floor(side === "below" ? under(at) : over(at)));
  const h = Math.min(p.h, most);
  const y = side === "below" ? at.y + at.height - EDGE + GAP - EDGE : at.y + EDGE - GAP - h - EDGE;
  const width = Math.round(p.w + 2 * EDGE);
  return {
    side,
    card: at,
    most,
    box: {
      x: within(at.x + p.x, area.x, area.x + area.width - width),
      y: Math.round(y),
      width,
      height: Math.round(h + 2 * EDGE),
    },
  };
}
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
  /** Recall was set to open with the computer, once. After that the switch in its menu is theirs alone. */
  login: boolean;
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
    login: k.login === true,
    toast: all(k.toast?.dx, k.toast?.dy) ? (k.toast as { dx: number; dy: number }) : null,
    theme:
      (k.theme as unknown) === "light" || (k.theme as unknown) === "dark"
        ? (k.theme as unknown as "light" | "dark")
        : null,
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
