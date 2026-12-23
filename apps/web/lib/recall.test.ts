import { describe, expect, it } from "vitest";
import { Slug } from "@/content/schemas";
import { recallOpenPath, recallReturn } from "./recall";

const state = "a".repeat(32);
describe("coming back from sign-in to Recall", () => {
  it("returns only to our own hand-over route", () => {
    expect(recallReturn(recallOpenPath(state))).toBe(`/api/recall/open?state=${state}`);
    for (const bad of [
      undefined,
      "",
      "/dashboard",
      "https://evil.io",
      `//evil.io/api/recall/open?state=${state}`,
      "/api/recall/open?state=x",
      `/api/recall/open?state=${state}&next=//evil.io`,
      `/api/recall/open?state=${state}\n`,
    ])
      expect(recallReturn(bad)).toBeNull();
  });
  it("keeps Recall's addresses out of reach of page names", () => {
    for (const s of ["recall", "mcp"]) expect(Slug.safeParse(s).success).toBe(false);
  });
});
