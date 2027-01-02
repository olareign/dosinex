import { describe, expect, it } from "vitest";
import {
  CARD_WIDTH,
  inApp,
  cornerOf,
  keepsOut,
  onScreen,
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
    expect(sized(box, 5000, area).height).toBe(644);
    expect(sized(box, 5000, { ...area, height: 300 })).toMatchObject({ y: 25, height: 300 });
  });
  it("takes the size it is dragged to, within reason and on the screen", () => {
    expect(shaped(box, { w: 600, h: 420 }, area)).toMatchObject({ width: 600, height: 420 });
    expect(shaped(box, { w: 10, h: 10 }, area)).toMatchObject({ width: 300, height: 300 });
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
    toast: null, theme: null,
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
