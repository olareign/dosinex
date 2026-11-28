import { describe, expect, it, vi } from "vitest";
import { SearchFilters, type Candidate } from "@/content/discovery";

vi.mock("@/lib/env", () => ({ env: () => ({ GROQ_API_KEY: undefined, GROQ_MODEL: "m" }) }));
vi.mock("@/lib/ratelimit", () => ({ takeRecruiterRun: async () => true }));

const { draftOutreach, interpretSearch, summariseCandidate } = await import("./sourcing");

const ada: Candidate = {
  slug: "ada",
  name: "Ada Obi",
  headline: "Backend engineer",
  summary: "Payments.",
  location: "Lagos",
  yearsExperience: 6,
  availability: "",
  competencies: ["TypeScript"],
  experiences: [],
  projects: [
    {
      id: "p1",
      title: "Payments API",
      role: "Lead",
      location: "Lagos",
      years: "2024",
      scope: "Node.js",
      status: "completed",
    },
  ],
  certifications: [],
  education: [],
};
const allow = async () => true;

describe("interpretSearch", () => {
  it("uses the model's filters after checking and clamping them", async () => {
    const ask = vi.fn(async () => ({
      keywords: ["Node.js", " ", "x".repeat(90)],
      location: "Lagos",
      minYears: 400,
      openOnly: true,
    }));
    const r = await interpretSearch("r@x.com", "senior node dev in lagos", { ask, allow });
    expect(r.by).toBe("ai");
    expect(r.filters).toEqual({
      keywords: ["Node.js", "x".repeat(40)],
      location: "Lagos",
      minYears: 70,
      openOnly: true,
    });
  });

  it("falls back to plain keywords when AI is off, over its limit, fails or answers in the wrong shape", async () => {
    const plain = { keywords: ["Node.js"], location: "", minYears: 5, openOnly: false };
    expect(await interpretSearch("r", "Node.js 5 years", { ask: null })).toEqual({ filters: plain, by: "plain" });
    expect(await interpretSearch("r", "Node.js 5 years", { ask: async () => ({}), allow: async () => false })).toEqual({
      filters: plain,
      by: "plain",
    });
    expect(
      await interpretSearch("r", "Node.js 5 years", {
        ask: async () => {
          throw new Error("down");
        },
        allow,
      }),
    ).toEqual({ filters: plain, by: "plain" });
    expect(await interpretSearch("r", "Node.js 5 years", { ask: async () => ({ keywords: "nope" }), allow })).toEqual({
      filters: plain,
      by: "plain",
    });
  });

  it("never asks the model about an empty request", async () => {
    const ask = vi.fn();
    expect((await interpretSearch("r", "   ", { ask, allow })).filters).toEqual(SearchFilters.parse({}));
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("summariseCandidate", () => {
  it("sends only the recruiter-visible profile", async () => {
    const ask = vi.fn<(a: { user: string }) => Promise<unknown>>(async () => ({
      summary: "S",
      strengths: ["a"],
      gaps: [],
    }));
    await summariseCandidate("r", ada, SearchFilters.parse({ keywords: ["Go"] }), { ask, allow });
    const sent = JSON.parse(ask.mock.calls[0]![0].user);
    expect(Object.keys(sent.profile)).not.toContain("publicEmail");
    expect(sent.search.keywords).toEqual(["Go"]);
  });

  it("without AI, builds the summary from the evidence and names what is not shown", async () => {
    const r = await summariseCandidate("r", ada, SearchFilters.parse({ keywords: ["TypeScript", "Go"] }), {
      ask: null,
    });
    expect(r.by).toBe("plain");
    expect(r.summary.strengths).toEqual(["TypeScript: listed as a key skill"]);
    expect(r.summary.gaps).toEqual(["Go: not shown on the profile"]);
  });
});

describe("draftOutreach", () => {
  const recruiter = { email: "r@x.com", name: "Chi Eze", company: "Brightpath" };
  it("without AI, writes a plain message that names a real project", async () => {
    const r = await draftOutreach(recruiter, ada, "a backend lead", { ask: null });
    expect(r.by).toBe("plain");
    expect(r.message).toContain("Hi Ada,");
    expect(r.message).toContain("“Payments API”");
    expect(r.message).toContain("We're looking for: a backend lead");
  });
  it("rejects an empty AI draft and falls back", async () => {
    const r = await draftOutreach(recruiter, ada, "", { ask: async () => ({ message: "" }), allow });
    expect(r.by).toBe("plain");
  });
});
