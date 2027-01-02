import { describe, expect, it } from "vitest";
import { guessFields } from "./cv-brief.js";
import { DEFAULT_FIELDS } from "./admin.js";

describe("guessFields", () => {
  it("puts the CV's own jobs first, then the fields next to them", () => {
    const got = guessFields(["Senior Backend Engineer"], ["NestJS", "PostgreSQL"], [], DEFAULT_FIELDS);
    expect(got[0]).toBe("Backend engineer");
    expect(got).toContain("Full-stack");
  });
  it("counts past calls, and never guesses General", () => {
    const got = guessFields([], [], ["Mobile developer interview"], DEFAULT_FIELDS);
    expect(got[0]).toBe("Mobile");
    expect(got).not.toContain("General");
  });
  it("matches a field an admin added on its own words, and nothing for nothing", () => {
    expect(guessFields(["Security analyst"], [], [], [...DEFAULT_FIELDS, "Security"])).toEqual(["Security"]);
    expect(guessFields([], [], [], DEFAULT_FIELDS)).toEqual([]);
  });
});
