import { describe, expect, it } from "vitest";
import { numberList, questionGroups, type MapQuestion } from "./question-map";

const q = (n: number, over: Partial<MapQuestion> = {}): MapQuestion => ({
  id: `q${n}`,
  section: "",
  answered: false,
  flagged: false,
  ...over,
});
const many = (count: number, over: (i: number) => Partial<MapQuestion> = () => ({})) =>
  Array.from({ length: count }, (_, i) => q(i, over(i)));

describe("question map groups", () => {
  it("puts a short test in one group", () => {
    const g = questionGroups(many(8));
    expect(g).toHaveLength(1);
    expect(g[0].label).toBe("Questions 1–8");
  });
  it("splits a long test without sections into blocks of ten, the last one short", () => {
    const g = questionGroups(many(24));
    expect(g.map((x) => x.label)).toEqual(["Questions 1–10", "Questions 11–20", "Questions 21–24"]);
    expect(g[2].items.map((x) => x.index)).toEqual([20, 21, 22, 23]);
  });
  it("uses the recruiter's sections in order, with unnamed ones together", () => {
    const g = questionGroups([
      q(0, { section: "Knowledge" }),
      q(1, { section: "Knowledge" }),
      q(2, { section: "Written" }),
      q(3),
    ]);
    expect(g.map((x) => [x.label, x.total])).toEqual([
      ["Knowledge", 2],
      ["Written", 1],
      ["Other questions", 1],
    ]);
  });
  it("counts answered per group", () => {
    const g = questionGroups(many(12, (i) => ({ answered: i % 2 === 0 })));
    expect(g.map((x) => `${x.answered}/${x.total}`)).toEqual(["5/10", "1/2"]);
  });
  it("filters to what still needs an answer without renumbering", () => {
    const g = questionGroups(
      many(12, (i) => ({ answered: i !== 3 && i !== 11 })),
      "todo",
    );
    expect(g.flatMap((x) => x.items.map((i) => i.index + 1))).toEqual([4, 12]);
    // The group still reports its whole progress, not only what is shown.
    expect(g[0].total).toBe(10);
  });
  it("shows only flagged questions, and nothing when none are flagged", () => {
    expect(
      questionGroups(
        many(5, (i) => ({ flagged: i === 2 })),
        "flagged",
      )[0].items[0].index,
    ).toBe(2);
    expect(questionGroups(many(5), "flagged")).toEqual([]);
  });
  it("handles an empty test", () => {
    expect(questionGroups([])).toEqual([]);
  });
});

describe("question numbers in words", () => {
  it("reads naturally", () => {
    expect(numberList([])).toBe("");
    expect(numberList([3])).toBe("4");
    expect(numberList([3, 8])).toBe("4 and 9");
    expect(numberList([3, 8, 11])).toBe("4, 9 and 12");
  });
  it("shortens a long list", () => {
    expect(numberList([0, 1, 2, 3, 4, 5, 6, 7], 6)).toBe("1, 2, 3, 4, 5, 6 and 2 more");
  });
});
