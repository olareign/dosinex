import { describe, expect, it } from "vitest";
import { clip, sameJson } from "./code-run.js";

describe("sameJson", () => {
  it("compares values, lists and objects deeply", () => {
    expect(sameJson([1, { a: "x", b: [2] }], [1, { b: [2], a: "x" }])).toBe(true);
    expect(sameJson([1, 2], [2, 1])).toBe(false);
    expect(sameJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameJson(null, {})).toBe(false);
    expect(sameJson("1", 1)).toBe(false);
  });
  it("treats nearly equal numbers as equal", () => {
    expect(sameJson(0.1 + 0.2, 0.3)).toBe(true);
  });
  it("clips long text", () => {
    expect(clip("abcdef", 3)).toBe("abc… (cut)");
    expect(clip("ab", 3)).toBe("ab");
  });
});
