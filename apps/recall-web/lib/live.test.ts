import { describe, expect, it } from "vitest";
import { terms } from "./listen";
import { wholeLines } from "./live";

describe("lines of feedback", () => {
  it("waits for the end of a line, wherever the pieces were cut", () => {
    const sent = '{"part":{"headline":"One"}}\n{"done":1}\n';
    for (let cut = 0; cut <= sent.length; cut++) {
      const a = wholeLines(sent.slice(0, cut));
      const b = wholeLines(a.rest + sent.slice(cut));
      expect([...a.lines, ...b.lines, b.rest]).toEqual(['{"part":{"headline":"One"}}', '{"done":1}', ""]);
    }
  });
});
describe("words to listen for", () => {
  it("stays inside what the listener accepts", () => {
    expect(terms(["Kudi  Pay", "<b>Go</b>", "", "one two three four five six", "x".repeat(50)])).toEqual([
      "Kudi Pay",
      "b Go /b",
    ]);
    const many = terms(Array.from({ length: 200 }, (_, i) => `Company number ${i}`));
    expect(many.length).toBeLessThanOrEqual(100);
    expect(many.join("").length).toBeLessThanOrEqual(1000);
  });
});
