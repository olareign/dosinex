import { describe, expect, it } from "vitest";
import { CardDetails, guessFields, isRole, jobTopics, joinTopics, nameOn, whyFields, withCalls } from "./cv-brief.js";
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

describe("the name on a CV", () => {
  it("is the line that reads like a name", () => {
    expect(nameOn("Ada Obi\nSenior engineer")).toBe("Ada Obi");
    expect(nameOn("CURRICULUM VITAE\nADA OBI\nLagos")).toBe("Ada Obi");
  });
  it("is empty rather than a guess", () => {
    for (const words of ["", "ada@example.com\n+234 800 000 0000", "senior backend engineer with ten years"])
      expect(nameOn(words)).toBe("");
  });
});

describe("what past calls add", () => {
  const brief = { summary: "", topics: [], fields: ["Backend engineer"], roles: ["Backend Developer"] };
  it("offers the roles they interviewed for, once each, and says why", () => {
    const got = withCalls(brief, ["AI engineer", "AI engineer", "backend developer"], DEFAULT_FIELDS);
    expect(got.fields).toEqual(["Backend engineer", "AI engineer"]);
    expect(got.why?.["AI engineer"]).toBe("Your role on a past call");
    expect(got.roles.filter((r) => /backend developer/i.test(r))).toHaveLength(1);
    expect(got.roles).toContain("AI engineer");
  });
  it("never takes the word for a call with no role as a role", () => {
    expect(isRole("")).toBe(false);
    expect(isRole("Interview")).toBe(false);
    expect(isRole("Platform engineer")).toBe(true);
    expect(isRole("Planning call with the support team")).toBe(false);
    expect(isRole("Weekly stand-up")).toBe(false);
    expect(isRole("Call centre agent")).toBe(true);
  });
  it("says which job a field came from, or which field it is close to", () => {
    const why = whyFields(
      ["Backend engineer", "Full-stack"],
      [{ text: "Backend Developer", label: "Backend Developer at Kora Foods" }],
    );
    expect(why["Backend engineer"]).toBe("Backend Developer at Kora Foods");
    expect(why["Full-stack"]).toBe("Close to Backend engineer");
  });
});

describe("topics from the CV and the job together", () => {
  it("reads a job's own words, and nothing from an empty one", () => {
    const got = jobTopics("Skills: Node.js, PostgreSQL\n- Incident response\nYou will own our CI/CD.");
    expect(got).toEqual(expect.arrayContaining(["Node.js", "PostgreSQL", "Incident response", "CI/CD"]));
    expect(jobTopics("  \n ")).toEqual([]);
  });
  it("puts what both name first, then the job, then the CV, with no repeats", () => {
    expect(joinTopics(["Redis caching", "PostgreSQL performance"], ["PostgreSQL", "Kubernetes"])).toEqual([
      "PostgreSQL performance",
      "Kubernetes",
      "Redis caching",
    ]);
  });
});

describe("the details kept for the next call", () => {
  it("fills in what is missing, drops the company, and refuses what is too long", () => {
    expect(CardDetails.parse({ role: " Engineer ", company: "Harbour Pay" })).toEqual({
      name: "",
      cvId: null,
      summary: "",
      field: "",
      role: "Engineer",
      job: "",
      topics: [],
      more: "",
    });
    expect(CardDetails.safeParse({ job: "x".repeat(8001) }).success).toBe(false);
  });
});
