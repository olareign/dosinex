import { expect, it } from "vitest";
import { weeksOf } from "./month";

const edge = (y: number, m: number) => {
  const w = weeksOf(y, m);
  return [w.length, w[0]![0]!.getDate(), w.at(-1)![6]!.getDate()];
};

it("starts every week on Monday and holds the whole month", () => {
  expect(weeksOf(2026, 11).every((w) => w.length === 7 && w[0]!.getDay() === 1)).toBe(true);
  expect(edge(2026, 11)).toEqual([5, 30, 3]);
  // Four weeks exactly, a leap year, and a month that starts on a Sunday.
  expect(edge(2027, 1)).toEqual([4, 1, 28]);
  expect(edge(2028, 1)).toEqual([5, 31, 5]);
  expect(edge(2026, 10)).toEqual([6, 26, 6]);
});
