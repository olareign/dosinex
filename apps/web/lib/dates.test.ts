import { describe, expect, it } from "vitest";
import { formatWhen } from "./dates";

describe("formatWhen", () => {
  it("writes the time in West Africa Time, the way the rule book shows it", () => {
    expect(formatWhen("2026-10-27T08:12:00.000Z")).toBe("27 Oct 2026, 9:12 AM WAT");
  });
  it("moves to the next day when Lagos has passed midnight", () => {
    expect(formatWhen("2026-12-31T23:30:00.000Z")).toBe("1 Jan 2027, 12:30 AM WAT");
  });
});
