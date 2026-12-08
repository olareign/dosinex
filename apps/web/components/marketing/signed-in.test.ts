import { describe, expect, it } from "vitest";
import { NAV } from "@/content/marketing";
import { hasSession } from "./signed-in";

describe("marketing header", () => {
  it("counts as signed in only when the session has a user", () => {
    expect(hasSession({ user: { email: "a@b.test" } })).toBe(true);
    for (const body of [null, undefined, {}, { user: null }, "nope"]) expect(hasSession(body)).toBe(false);
  });

  it("links to Featured", () => {
    expect(NAV.map((item) => item.href)).toContain("/featured");
  });
});
