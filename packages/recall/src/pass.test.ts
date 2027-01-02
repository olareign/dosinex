import { describe, expect, it } from "vitest";
import { DEFAULT_RECALL_SETTINGS, describeRecallChanges, passesOnSale, RecallSettings } from "./admin.js";
import { hoursNow, passName, passTier, type PlanNow, returnedPass, sayExtraScreenshots } from "./pass.js";

const REF = `rcl_${"a".repeat(32)}`;

describe("the pass someone comes back from paying for", () => {
  it("is found when Paystack adds its own reference next to ours", () => {
    const back = new URL(`https://recall.test/plan?reference=${REF}&trxref=${REF}&reference=${REF}`);
    expect(returnedPass(back.searchParams.getAll("reference"))).toBe(REF);
  });
  it("is found when there is only one, and nothing else counts", () => {
    expect(returnedPass(REF)).toBe(REF);
    for (const other of [undefined, "", [], "dsx_1", `${REF},${REF}`]) expect(returnedPass(other)).toBeNull();
  });
});

describe("which passes are sold", () => {
  const old = [1, 7, 30, 90].map((days) => ({ days, usdCents: 500, ngnKobo: 500_000 }));
  it("fills in settings saved before passes had their own hours and switch, and drops the old 90 days", () => {
    const { passes } = RecallSettings.parse({ ...DEFAULT_RECALL_SETTINGS, passes: old });
    expect(passes.map((p) => [p.usdCents, p.liveHours, p.onSale])).toEqual([
      [500, 3, true],
      [500, 10, true],
      [500, 38, true],
    ]);
    expect(passesOnSale(old).map((p) => p.days)).toEqual([1, 7, 30]);
  });
  it("needs one on sale, and says each change in plain words", () => {
    const [day, week, month] = DEFAULT_RECALL_SETTINGS.passes;
    const none = [day, week, month].map((p) => ({ ...p, onSale: false }));
    expect(RecallSettings.safeParse({ ...DEFAULT_RECALL_SETTINGS, passes: none }).success).toBe(false);
    expect(
      describeRecallChanges(DEFAULT_RECALL_SETTINGS, {
        ...DEFAULT_RECALL_SETTINGS,
        passes: [day, { ...week, liveHours: 8 }, { ...month, onSale: false }],
      }),
    ).toEqual(["7-day pass, live hours: 10 to 8", "30-day pass: on sale to not on sale"]);
  });
});

describe("live time used and left", () => {
  const plan = (left: number, of = 36_000, over: Partial<PlanNow> = {}): PlanNow => ({
    access: "pass",
    selling: true,
    usedSeconds: 99_999,
    pass: { endsAt: "", practices: 8, practicesLeft: 8, liveSeconds: of, liveSecondsLeft: left },
    ...over,
  });
  it("counts what was used from the pass, not from passes before it", () => {
    expect(hoursNow(plan(27_000))).toEqual({
      leftSeconds: 27_000,
      usedSeconds: 9_000,
      ofSeconds: 36_000,
      part: 0.25,
      state: "fine",
    });
  });
  it("says when it is running low and when it is gone", () => {
    const states = [3_601, 3_600, 1_801, 1_800, 60, 59, 0].map((left) => hoursNow(plan(left)).state);
    expect(states).toEqual(["fine", "low", "low", "last", "last", "out", "out"]);
    expect(hoursNow(plan(0, 0))).toMatchObject({ state: "out", part: 1 });
  });
  it("shows only what was used when nothing is counted, even with a pass, and copes with an older API", () => {
    expect(hoursNow(plan(100, 200, { access: "open" }))).toMatchObject({ state: "unlimited", usedSeconds: 99_999 });
    expect(hoursNow({ access: "tester", selling: true, pass: null })).toMatchObject({ usedSeconds: 0 });
    expect(hoursNow({ access: "free", selling: true, pass: null, usedSeconds: 60 })).toMatchObject({ state: "none" });
  });
});

describe("the name of a pass", () => {
  it("goes by its length", () => {
    expect([1, 7, 30].map(passTier)).toEqual(["Bronze", "Silver", "Gold"]);
    expect([1, 30].map(passName)).toEqual(["Bronze pass (1 day)", "Gold pass (30 days)"]);
  });
});

it("says what an extra screenshot takes in one plain line", () => {
  expect(sayExtraScreenshots(3)).toBe("Extra screenshots use 3 minutes each.");
  expect(sayExtraScreenshots(1)).toBe("Extra screenshots use 1 minute each.");
});
