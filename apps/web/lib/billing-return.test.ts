import { describe, expect, it } from "vitest";
import { returnedReference } from "./billing-return";

describe("the payment someone comes back from", () => {
  it("is found when Paystack adds its own reference next to ours", () => {
    const back = new URL("https://dosinex.test/dashboard/billing?reference=dsx_1&trxref=dsx_1&reference=dsx_1");
    expect(returnedReference(back.searchParams.getAll("reference"))).toBe("dsx_1");
  });
  it("is found when there is only one", () => expect(returnedReference("dsx_1")).toBe("dsx_1"));
  it("is nothing on an ordinary visit, or when it is empty or far too long", () => {
    expect(returnedReference(undefined)).toBeNull();
    expect(returnedReference("")).toBeNull();
    expect(returnedReference([])).toBeNull();
    expect(returnedReference("x".repeat(101))).toBeNull();
  });
});
