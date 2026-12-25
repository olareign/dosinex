import { describe, expect, it } from "vitest";
import { CARD_WIDTH, cornerOf, onScreen, sized, whereTo } from "./rules";

const area = { x: 0, y: 25, width: 1440, height: 875 };
const box = { x: 1000, y: 500, width: CARD_WIDTH, height: 200 };

describe("where an address opens", () => {
  const go = (a: string) => whereTo(a, "https://recall.dosinex.com", "https://dosinex.com");
  it("keeps Recall and its sign-in in the app", () => {
    expect(go("https://recall.dosinex.com/live")).toBe("here");
    expect(go("https://dosinex.com/recall/sign-in")).toBe("here");
  });
  it("sends other sites to the browser, look-alikes too", () => {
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
    expect(sized(box, 5000, area).height).toBe(484);
    expect(sized(box, 5000, { ...area, height: 300 })).toMatchObject({ y: 25, height: 300 });
  });
  it("goes to each corner", () => {
    expect(cornerOf(box, { x: 0, y: 0 }, area)).toMatchObject({ x: 0, y: 25 });
    expect(cornerOf(box, { x: 1, y: 1 }, area)).toMatchObject({ x: 1036, y: 700 });
  });
});
