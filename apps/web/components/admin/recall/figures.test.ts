import { describe, expect, it } from "vitest";
import { recallPaymentsQuery, recallPeopleQuery, recallRange } from "@/lib/admin-query";
import { buckets, capUse, compared, dollars, scale, shortNaira } from "./figures";

describe("Recall's figures", () => {
  it("never shows a small cost as free", () => {
    expect([dollars(0), dollars(4_000), dollars(1_234_000), dollars(20_000_000, false)]).toEqual([
      "$0.00",
      "under $0.01",
      "$1.23",
      "$20",
    ]);
  });
  it("warns at 80% and turns red only when the money is gone", () => {
    expect([79.9, 80, 99.9, 100, 140].map((n) => capUse(n, 100).tone)).toEqual([
      "green",
      "amber",
      "amber",
      "red",
      "red",
    ]);
    expect(capUse(99.9, 100).percent).toBe(99);
  });
  it("compares with the time before, and admits when there is nothing to compare", () => {
    expect(compared(30, 20, 7)).toEqual({ text: "▲ 50% on the previous 7 days", tone: "up" });
    expect(compared(10, 20, 30).tone).toBe("down");
    expect(compared(5, 0, 7).tone).toBe("same");
    expect(compared(5, 5, 84).text).toBe("Same as the previous 12 weeks");
  });
  it("draws days, or whole weeks over twelve weeks, and loses nothing", () => {
    const week = buckets([0, 1, 2, 3, 4, 5, 6], "2026-12-23");
    expect(week.at(-1)).toEqual({ value: 6, short: "23 Dec", label: "23 Dec 2026" });
    const long = buckets(Array(84).fill(1), "2026-12-23");
    expect(long).toHaveLength(12);
    expect(long.every((b) => b.value === 7)).toBe(true);
    expect(long.at(-1)!.label).toBe("17 Dec to 23 Dec 2026");
  });
  it("gives the axis a round top at or above the tallest bar", () => {
    for (const max of [0, 0.004, 0.9, 1, 3, 7, 14, 61, 100, 12_345]) {
      const { top, step } = scale(max);
      expect(top).toBeGreaterThanOrEqual(max);
      expect(Math.round(top / step)).toBeLessThanOrEqual(5);
    }
  });
  it("drops filters it does not know", () => {
    expect(recallPeopleQuery({ q: " ada ", status: "nonsense", page: "-1" })).toEqual({
      q: "ada",
      status: undefined,
      page: 0,
    });
    expect([recallRange({ days: "7" }), recallRange({ days: "9" }), recallRange({})]).toEqual([7, 30, 30]);
  });
  it("shortens naira for an axis", () => {
    expect([0, 4_500, 25_000, 1_200_000].map(shortNaira)).toEqual(["₦0", "₦4,500", "₦25k", "₦1.2m"]);
  });
  it("ignores payment filters it does not know", () => {
    expect(recallPaymentsQuery({ status: "review", pass: "30", page: "2" })).toMatchObject({
      status: "review",
      pass: 30,
      page: 1,
    });
    expect(recallPaymentsQuery({ status: "stolen", pass: "31" })).toMatchObject({ status: undefined, pass: undefined });
  });
});
