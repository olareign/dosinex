import { describe, expect, it } from "vitest";
import {
  CARD_WIDTH,
  inApp,
  cornerOf,
  keepsOut,
  onScreen,
  panelAt,
  quickAt,
  readKept,
  shaped,
  sized,
  toastAt,
  toastFor,
  whereTo,
} from "./rules";

const area = { x: 0, y: 25, width: 1440, height: 875 };
const box = { x: 1000, y: 500, width: CARD_WIDTH, height: 200 };

describe("where an address opens", () => {
  const go = (a: string) => whereTo(a, "https://recall.dosinex.com");
  it("keeps Recall in the app", () => {
    expect(go("https://recall.dosinex.com/live")).toBe("here");
  });
  it("sends other sites to the browser, Dosinex and look-alikes too", () => {
    expect(go("https://dosinex.com/login")).toBe("browser");
    expect(go("https://recall.dosinex.com.evil.example/")).toBe("browser");
    expect(go("https://someone.dosinex.com/")).toBe("browser");
    expect(go("https://recall.dosinex.com@evil.example/")).toBe("browser");
  });
  it("opens nothing that is not a website", () => {
    for (const a of ["file:///etc/passwd", "javascript:alert(1)", "http://recall.dosinex.com/", "smb://x/y", ""])
      expect(go(a)).toBe("nowhere");
  });
});
describe("the card's place", () => {
  it("comes back when its screen is gone", () => {
    expect(onScreen({ ...box, x: 3000, y: -400 }, area)).toMatchObject({ x: 1440 - CARD_WIDTH, y: 25 });
  });
  it("grows away from the nearest edge, and never off the screen", () => {
    expect(sized({ ...box, y: 30 }, 300, area)).toMatchObject({ y: 30, height: 324 });
    expect(sized({ ...box, y: 700 }, 300, area)).toMatchObject({ y: 576, height: 324 });
    expect(sized(box, 5000, area).height).toBe(875);
    expect(sized(box, 5000, { ...area, height: 300 })).toMatchObject({ y: 25, height: 300 });
  });
  it("takes the size it is dragged to, within reason and on the screen", () => {
    expect(shaped(box, { w: 900, h: 420 }, area)).toMatchObject({ width: 900, height: 420 });
    // Never so narrow that the buttons in its bottom row are cut off.
    expect(shaped(box, { w: 10, h: 10 }, area)).toMatchObject({ width: 784, height: 320 });
    const most = shaped(box, { w: 9000, h: 9000 }, area);
    expect(most.x + most.width).toBeLessThanOrEqual(area.x + area.width);
    expect(most.y + most.height).toBeLessThanOrEqual(area.y + area.height);
    // Growing with its answer keeps the width it was given.
    expect(sized({ ...box, width: 600 }, 200, area).width).toBe(600);
  });
  it("goes to each corner", () => {
    expect(cornerOf(box, { x: 0, y: 0 }, area)).toMatchObject({ x: 0, y: 25 });
    expect(cornerOf(box, { x: 1, y: 1 }, area)).toMatchObject({ x: 1440 - CARD_WIDTH, y: 700 });
  });
});
describe("where a form opens beside the card", () => {
  const card = { x: 300, y: 40, width: CARD_WIDTH, height: 423 };
  const form = { x: 53, w: 586, h: 340 };
  /** What is drawn sits 12 inside each window. */
  const drawn = (b: { y: number; height: number }) => ({ top: b.y + 12, end: b.y + b.height - 12 });
  it("goes below the card with a gap, and never touches the card's size", () => {
    const r = panelAt(card, form, area);
    expect(r.side).toBe("below");
    expect(r.card).toEqual(card);
    expect(drawn(r.box).top - drawn(card).end).toBe(10);
    expect(r.box).toMatchObject({ x: 353, width: 610, height: 364 });
  });
  it("goes above when only that side has room", () => {
    const low = { ...card, y: 460 };
    const r = panelAt(low, form, area);
    expect(r.side).toBe("above");
    expect(r.card).toEqual(low);
    expect(drawn(low).top - drawn(r.box).end).toBe(10);
  });
  it("keeps the side it is on while there is room, so it does not jump about", () => {
    const tall = { ...area, height: 1400 };
    expect(panelAt({ ...card, y: 480 }, form, tall, "above").side).toBe("above");
    expect(panelAt({ ...card, y: 480 }, form, tall, "below").side).toBe("below");
  });
  it("slides the card just enough when neither side has room, and keeps its size", () => {
    const mid = { ...card, y: 220 };
    const r = panelAt(mid, form, area);
    expect(r.card).toMatchObject({ x: mid.x, width: mid.width, height: mid.height });
    expect(r.card.y).toBeLessThan(mid.y);
    expect(r.box.height).toBe(364);
    expect(r.box.y + r.box.height).toBeLessThanOrEqual(area.y + area.height);
    // While the person is dragging the card, it stays under their hand.
    expect(panelAt(mid, form, area, "below", false).card).toEqual(mid);
  });
  it("is shorter, and scrolls, only on a screen too low for both", () => {
    const small = { x: 0, y: 0, width: 1024, height: 640 };
    const r = panelAt({ ...card, y: 100 }, { ...form, h: 500 }, small);
    expect(r.card.y).toBe(0);
    expect(r.most).toBeLessThan(500);
    expect(r.box.y + r.box.height).toBeLessThanOrEqual(640);
  });
  it("stays on the screen sideways", () => {
    const r = panelAt({ ...card, x: 900 }, { x: 509, w: 338, h: 200 }, area);
    expect(r.box.x + r.box.width).toBeLessThanOrEqual(1440);
  });
});
describe("whether the card stays out of a shared screen", () => {
  it("promises nothing for a computer it was not tried on", () => {
    for (const [p, v] of [
      ["darwin", "26.7.3"],
      ["darwin", "14.5"],
      ["win32", "10.0.22631"],
      ["darwin", ""],
    ] as const)
      expect(keepsOut(p, v)).toBe(false);
  });
  it("counts only the same system and version", () => {
    const tried = [{ platform: "darwin", major: 14 }];
    expect(keepsOut("darwin", "14.7.1", tried)).toBe(true);
    expect(keepsOut("darwin", "15.0", tried)).toBe(false);
    expect(keepsOut("win32", "14.0", tried)).toBe(false);
  });
});

describe("the small window that starts a call", () => {
  it("opens in the middle near the top, and stays where it was moved when it grows", () => {
    expect(quickAt(300, area)).toEqual({ x: 520, y: 97, width: 400, height: 300 });
    expect(quickAt(420, area, { x: 40, y: 200, width: 400, height: 300 })).toMatchObject({
      x: 40,
      y: 200,
      height: 420,
    });
  });
  it("never leaves the screen", () => {
    const b = quickAt(5000, area);
    expect(b.y).toBeGreaterThanOrEqual(area.y);
    expect(b.y + b.height).toBeLessThanOrEqual(area.y + area.height);
  });
});
describe("what is kept on this computer", () => {
  const usual = {
    place: { x: 1, y: 1, solid: 100 },
    at: null,
    size: null,
    quick: true,
    told: false,
    behind: false,
    ready: false,
    login: false,
    toast: null,
    theme: null,
  };
  it("starts with the shortcut on", () => expect(readKept(null)).toEqual(usual));
  it("keeps the card's place from an older version", () => {
    expect(readKept({ place: { x: 0, y: 1, solid: 20 }, at: { x: 5, y: 6 } })).toEqual({
      ...usual,
      place: { x: 0, y: 1, solid: 20 },
      at: { x: 5, y: 6 },
    });
  });
  it("keeps the size they gave the card", () => {
    expect(readKept({ size: { w: 600, h: 400 } }).size).toEqual({ w: 600, h: 400 });
    expect(readKept({ size: { w: "wide" } }).size).toBeNull();
  });
  it("replaces only what is damaged", () => {
    expect(readKept({ place: "x", at: { x: "1", y: 2 }, quick: false, told: "yes" })).toEqual({
      ...usual,
      quick: false,
    });
  });
});

describe("the corner alert", () => {
  const fine = { left: 7200, broken: false, lost: false };
  it("says nothing with plenty of time and a good connection", () => {
    expect(toastFor(fine, false)).toBeNull();
    expect(toastFor({ ...fine, left: null }, false)).toBeNull();
  });
  it("counts down the last 30 minutes, red for the last 10, and offers more time", () => {
    expect(toastFor({ ...fine, left: 1781 }, false)).toEqual({
      tone: "warn",
      mark: "clock",
      text: "29:41 left",
      act: "buy",
    });
    expect(toastFor({ ...fine, left: 552.4 }, false)).toEqual({
      tone: "bad",
      mark: "clock",
      text: "9:12 left",
      act: "buy",
    });
    expect(toastFor({ ...fine, left: 0 }, false)).toEqual({
      tone: "bad",
      mark: "alert",
      text: "Pass used up",
      act: "buy",
    });
  });
  it("puts the connection before the time", () => {
    expect(toastFor({ ...fine, left: 300, broken: true }, false)?.text).toBe("Reconnecting\u2026");
    expect(toastFor({ ...fine, lost: true, broken: true }, false)).toEqual({
      tone: "bad",
      mark: "alert",
      text: "Can\u2019t connect",
      act: "again",
    });
    expect(toastFor(fine, true)).toEqual({ tone: "ok", mark: "ok", text: "Connected", act: null });
  });
  it("sits by the card's corner, where it was dragged, and never off the screen", () => {
    const card = { x: 900, y: 300, width: 432, height: 400 };
    expect(toastAt(card, 200, null, area)).toEqual({ x: 1120, y: 706, width: 200, height: 56 });
    expect(toastAt(card, 200, { dx: -300, dy: -100 }, area)).toMatchObject({ x: 1032, y: 600 });
    expect(toastAt({ ...card, y: 800 }, 200, null, area).y).toBe(844);
  });
  it("keeps where it was dragged, and drops a damaged place", () => {
    expect(readKept({ toast: { dx: -40, dy: 8 } }).toast).toEqual({ dx: -40, dy: 8 });
    expect(readKept({ toast: { dx: "x" } }).toast).toBeNull();
  });
});

describe("what the app keeps in its own window", () => {
  it("keeps starting a call, practice and signing in", () => {
    for (const p of [
      "/start",
      "/start?ended=abc",
      "/live",
      "/live/abc?x=1",
      "/practice",
      "/practice/3",
      "/sign-in?ended=1",
      "/sign-up",
      "/desktop",
      "/quick",
    ])
      expect(inApp(p)).toBe(true);
  });
  it("sends the rest of Recall to the browser", () => {
    for (const p of ["/", "/home", "/cues", "/memory", "/past/1", "/plan", "/account", "/get", "/lively"])
      expect(inApp(p)).toBe(false);
  });
});

describe("light or dark", () => {
  it("keeps the person's choice and drops anything else", () => {
    expect(readKept({ theme: "dark" }).theme).toBe("dark");
    expect(readKept({ theme: "light" }).theme).toBe("light");
    expect(readKept({ theme: "blue" }).theme).toBeNull();
  });
});
