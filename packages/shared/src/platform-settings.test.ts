import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, describeChanges, PlatformSettings, pricedProducts } from "./platform-settings.js";

describe("platform settings", () => {
  it("defaults to what the product sold before anything was saved", () => {
    expect(DEFAULT_SETTINGS.prices.talent_30).toEqual({ amountKobo: 3_000_00, onSale: true });
    expect(DEFAULT_SETTINGS.free).toEqual({ projects: null, savedCvs: 3, aiRunsPerDay: 5 });
    expect(DEFAULT_SETTINGS.recruiter).toEqual({ trialDays: 14, trialCandidates: 5, paidCandidates: 10 });
    expect(Object.values(DEFAULT_SETTINGS.features).every(Boolean)).toBe(true);
  });

  it("fills in anything a stored row does not have yet", () => {
    const stored = PlatformSettings.parse({ features: { tailoring: false } });
    expect(stored.features).toMatchObject({ tailoring: false, payments: true });
    expect(stored.pro.savedCvs).toBe(10);
  });

  it("refuses prices and limits outside what makes sense", () => {
    const bad = (value: unknown) => PlatformSettings.safeParse(value).success;
    expect(bad({ prices: { talent_7: { amountKobo: 0, onSale: true } } })).toBe(false);
    expect(bad({ prices: { talent_7: { amountKobo: 100.5, onSale: true } } })).toBe(false);
    expect(bad({ free: { savedCvs: -1 } })).toBe(false);
    expect(bad({ free: { projects: 0 } })).toBe(false);
  });

  it("prices the catalogue and says what changed", () => {
    const next = structuredClone(DEFAULT_SETTINGS);
    next.prices.talent_30.amountKobo = 4_000_00;
    next.free.projects = 4;
    next.features.tailoring = false;
    expect(pricedProducts(next).talent_30.amountKobo).toBe(4_000_00);
    expect(describeChanges(DEFAULT_SETTINGS, next)).toEqual([
      "Pro for 30 days: ₦3,000 to ₦4,000",
      "Free projects: no limit to 4",
      "AI CV tailoring: switched off",
    ]);
    expect(describeChanges(next, next)).toEqual([]);
  });
});
