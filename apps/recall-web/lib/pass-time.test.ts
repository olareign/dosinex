import { describe, expect, it } from "vitest";
import { timeLeft } from "./pass-time";

const now = Date.parse("2026-12-27T12:00:00Z");
const ends = (iso: string, tier: "Bronze" | "Silver" | "Gold" | null) => timeLeft({ endsAt: iso, tier }, now);

describe("how long a pass still runs", () => {
  it("counts days, then hours", () => {
    expect(ends("2027-01-06T11:00:00Z", "Gold").text).toBe("10 days left");
    expect(ends("2026-12-28T12:00:00Z", "Bronze").text).toBe("1 day left");
    expect(ends("2026-12-28T05:30:00Z", "Bronze").text).toBe("17 hours left");
    expect(ends("2026-12-27T13:00:00Z", "Bronze").text).toBe("1 hour left");
    expect(ends("2026-12-27T12:20:00Z", "Bronze").text).toBe("Less than an hour left");
  });
  it("never goes below nothing or above the whole ring", () => {
    expect(ends("2026-12-26T12:00:00Z", "Gold").part).toBe(0);
    expect(ends("2027-02-20T12:00:00Z", "Gold").part).toBe(1);
    expect(ends("2027-01-11T12:00:00Z", "Gold").part).toBe(0.5);
    expect(ends("2027-01-11T12:00:00Z", null).part).toBe(1);
  });
});
