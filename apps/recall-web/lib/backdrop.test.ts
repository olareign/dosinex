import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BACKDROPS, cover, isBackdrop, pictureOf } from "./backdrop";

describe("the places behind the person", () => {
  it("has a picture for each, light enough for a phone", () => {
    for (const { id } of BACKDROPS) {
      const file = `public${pictureOf(id)}`;
      // The room itself has no picture: it is what the camera sees.
      if (id === "none" || id === "blur") expect(existsSync(file)).toBe(false);
      else expect(statSync(file).size, id).toBeLessThan(200_000);
    }
  });
  it("ignores a kept choice that no longer exists", () => {
    expect(isBackdrop("office")).toBe(true);
    for (const v of ["beach", null, undefined, 3]) expect(isBackdrop(v)).toBe(false);
  });
  it("fills a frame of any shape from the middle of the picture", () => {
    expect(cover(1600, 900, 1280, 720)).toEqual({ x: 0, y: 0, w: 1600, h: 900 });
    const tall = cover(1600, 900, 720, 1280);
    expect(tall.h).toBe(900);
    expect(tall.w).toBeCloseTo(506.25);
    expect(tall.x).toBeCloseTo((1600 - 506.25) / 2);
  });
});
