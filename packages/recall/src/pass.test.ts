import { describe, expect, it } from "vitest";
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
