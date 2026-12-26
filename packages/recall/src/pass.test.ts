import { describe, expect, it } from "vitest";
import { DEFAULT_RECALL_SETTINGS, describeRecallChanges, passesOnSale, RecallSettings } from "./admin.js";
import { returnedPass } from "./pass.js";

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
  it("fills in settings saved before passes had their own hours and switch", () => {
    const { passes } = RecallSettings.parse({ ...DEFAULT_RECALL_SETTINGS, passes: old });
    expect(passes.map((p) => [p.usdCents, p.liveHours, p.onSale])).toEqual([
      [500, 3, true],
      [500, 12, true],
      [500, 20, true],
      [500, 45, false],
    ]);
    expect(passesOnSale(old).map((p) => p.days)).toEqual([1, 7, 30]);
  });
  it("needs one on sale, and says each change in plain words", () => {
    const [day, week, month, season] = DEFAULT_RECALL_SETTINGS.passes;
    const none = [day, week, month, season].map((p) => ({ ...p, onSale: false }));
    expect(RecallSettings.safeParse({ ...DEFAULT_RECALL_SETTINGS, passes: none }).success).toBe(false);
    expect(
      describeRecallChanges(DEFAULT_RECALL_SETTINGS, {
        ...DEFAULT_RECALL_SETTINGS,
        passes: [day, { ...week, liveHours: 10 }, month, { ...season, onSale: true }],
      }),
    ).toEqual(["7-day pass, live hours: 12 to 10", "90-day pass: not on sale to on sale"]);
  });
});
