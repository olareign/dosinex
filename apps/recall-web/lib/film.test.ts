import { describe, expect, it } from "vitest";
import { bitsFor } from "./film";

describe("how much is kept of each second", () => {
  it("grows with the picture, and a sharp video of five minutes still fits online", () => {
    expect(bitsFor(1280, 720)).toBeGreaterThan(3_000_000);
    expect(bitsFor(1920, 1080)).toBeGreaterThan(6_500_000);
    expect(((bitsFor(1920, 1080) + 128_000) / 8) * 300).toBeLessThan(300_000_000);
  });
  it("stays within reason for a tiny or a huge camera", () => {
    expect(bitsFor(320, 240)).toBe(2_500_000);
    expect(bitsFor(3840, 2160)).toBe(8_000_000);
  });
});
