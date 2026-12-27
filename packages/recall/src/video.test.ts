import { describe, expect, it } from "vitest";
import { FREE_VIDEO, PASS_SHIPPED } from "./pass.js";
import { saySpace, VIDEO_MAX_BYTES, videoBits, videoSize } from "./video.js";

describe("how big a video gets", () => {
  it("is Full HD up to five minutes, and HD after that", () => {
    expect(videoBits(1920, 1080, 300)).toBeGreaterThan(6_500_000);
    expect(videoBits(1280, 720, 300)).toBeGreaterThan(3_000_000);
    expect(videoBits(1920, 1080, 301)).toBe(2_500_000);
    // A tiny or a huge camera stays within reason.
    expect(videoBits(320, 240)).toBe(2_500_000);
    expect(videoBits(3840, 2160)).toBe(8_000_000);
  });
  it("always fits the space of the plan it is made with, at the longest that plan allows", () => {
    for (const p of [FREE_VIDEO, ...Object.values(PASS_SHIPPED)])
      for (const seconds of [30, 300, p.videoMinutes * 60].filter((s) => s <= p.videoMinutes * 60)) {
        const space = p.videoSpaceMb * 1e6;
        expect(videoSize(seconds, space)).toBeLessThan(Math.min(space, VIDEO_MAX_BYTES));
        // And is still worth watching.
        expect(videoBits(1280, 720, seconds, space)).toBeGreaterThanOrEqual(2_000_000);
      }
  });
  it("says space the way people do", () => {
    expect([100, 999, 1000, 1500].map(saySpace)).toEqual(["100 MB", "999 MB", "1 GB", "1.5 GB"]);
  });
});
