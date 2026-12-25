import { describe, expect, it } from "vitest";
import { passSpans, planTag, receiptLabel, type PaidPass, type ProductId } from "./billing.js";

const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString();
const bought = (product: ProductId, on: number): PaidPass => ({ reference: `r${on}`, product, settledAt: day(on) });
const tag = (passes: PaidPass[], now: number, plan: "free" | "pro" = "free") =>
  planTag({ plan, proUntil: passSpans(passes).at(-1)?.until }, passes, new Date(day(now)));

describe("the plan tag", () => {
  it("names each plan by the pass that was bought", () => {
    expect(tag([bought("talent_7", 0)], 1)).toMatchObject({ tier: "starter", name: "Starter", daysLeft: 6 });
    expect(tag([bought("talent_30", 0)], 1)).toMatchObject({ tier: "plus", name: "Plus", daysLeft: 29 });
    expect(tag([bought("talent_90", 0)], 1)).toMatchObject({ tier: "elite", name: "Elite", daysLeft: 89 });
  });
  it("goes the moment the plan ends, and is never there for someone who bought nothing", () => {
    expect(tag([bought("talent_7", 0)], 6.99)).toMatchObject({ daysLeft: 1 });
    expect(tag([bought("talent_7", 0)], 7)).toBeNull();
    expect(tag([], 0)).toBeNull();
  });
  it("runs down from full to empty", () => {
    expect(tag([bought("talent_30", 0)], 0)!.left).toBe(1);
    expect(tag([bought("talent_30", 0)], 15)!.left).toBeCloseTo(0.5);
  });
  it("shows a bigger plan at once, and the smaller one when only that is left", () => {
    const passes = [bought("talent_7", 0), bought("talent_90", 2)];
    expect(tag(passes, 3)).toMatchObject({ tier: "elite", daysLeft: 94 });
    expect(tag([bought("talent_30", 0), bought("talent_7", 1)], 32)).toMatchObject({ tier: "starter", daysLeft: 5 });
  });
  it("says Pro, with no countdown, for someone moved to Pro by hand", () => {
    expect(tag([], 0, "pro")).toEqual({ tier: "pro", name: "Pro", left: 1 });
  });
});

describe("receipts", () => {
  it("cover the days that pass added, starting where the one before it ends", () => {
    const [first, early, later] = passSpans([bought("talent_7", 20), bought("talent_7", 0), bought("talent_7", 3)]);
    expect([first!.from, first!.until]).toEqual([day(0), day(7)]);
    expect([early!.from, early!.until]).toEqual([day(7), day(14)]);
    expect([later!.from, later!.until]).toEqual([day(20), day(27)]);
  });
  it("have a number people can read out", () => expect(receiptLabel(7)).toBe("RCT-000007"));
});
