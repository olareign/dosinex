import { describe, expect, it } from "vitest";
import { CARD_WIDTH, cornerOf, keepsOut, onScreen, sized, whereTo } from "./rules";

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
    expect(sized(box, 5000, area).height).toBe(564);
    expect(sized(box, 5000, { ...area, height: 300 })).toMatchObject({ y: 25, height: 300 });
  });
  it("goes to each corner", () => {
    expect(cornerOf(box, { x: 0, y: 0 }, area)).toMatchObject({ x: 0, y: 25 });
    expect(cornerOf(box, { x: 1, y: 1 }, area)).toMatchObject({ x: 1036, y: 700 });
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
