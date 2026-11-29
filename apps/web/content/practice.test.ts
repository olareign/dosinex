import { describe, expect, it } from "vitest";
import { markPractice, PRACTICE, practiceById, rightAnswer } from "./practice";
import { isAutoKind } from "./assessments";

describe("practice tests", () => {
  it("only hold questions the computer marks, with unique ids", () => {
    for (const s of PRACTICE) {
      expect(s.items.length).toBeGreaterThanOrEqual(2);
      expect(s.items.every((i) => isAutoKind(i.kind))).toBe(true);
      expect(new Set(s.items.map((i) => i.id)).size).toBe(s.items.length);
    }
  });
  it("marks right and wrong answers and totals them", () => {
    const s = practiceById("workplace")!;
    const out = markPractice(s, {
      "workplace-1": { choice: [1] },
      "workplace-2": { choice: [0, 1] },
      "workplace-3": { truth: false },
      "workplace-4": { number: 16 },
    });
    expect(out.rows.map((r) => r.right)).toEqual([true, false, true, true, false]);
    expect(out).toMatchObject({ score: 3, max: 5 });
  });
  it("says the right answer in words", () => {
    const s = practiceById("workplace")!;
    expect(rightAnswer(s.items[0]!)).toBe("As soon as you know");
    expect(rightAnswer(s.items[3]!)).toBe("16");
  });
});
