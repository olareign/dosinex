import { describe, expect, it } from "vitest";
import {
  filtersFromParams,
  filtersToParams,
  parsePlainQuery,
  SearchFilters,
  searchCandidates,
  toCandidate,
  type Candidate,
} from "./discovery";
import { Site } from "./schemas";

const site = (over: Record<string, unknown> = {}) =>
  Site.parse({
    profile: {
      name: "Ada Obi",
      firstName: "Ada",
      headline: "Backend engineer",
      summary: "I build payment systems.",
      location: "Lagos, Nigeria",
      yearsExperience: 6,
      availability: "Open to full-time roles",
      publicEmail: "ada@example.com",
      whatsapp: "2348000000000",
      phone: "0800",
      private: { dateOfBirth: "1990-01-01", nationality: "Nigerian" },
    },
    competencies: ["TypeScript", "PostgreSQL"],
    experiences: [{ id: "e1", company: "Paystack-ish Ltd", role: "Senior Backend Engineer", startYear: 2021, notes: "Built Node.js services" }],
    projects: [
      {
        id: "p1",
        title: "Payments API",
        location: "Abuja",
        category: "fintech",
        role: "Lead developer",
        scope: "Card and transfer payment integration with webhooks",
        startYear: 2023,
        endYear: 2024,
        status: "completed",
      },
    ],
    referees: [{ id: "r1", name: "Secret Referee", position: "Boss", company: "X", phone: "1", email: "r@x.com" }],
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...over,
  });

const ada = toCandidate("ada", site());
const f = (over: Partial<SearchFilters> = {}) => SearchFilters.parse(over);

describe("toCandidate", () => {
  it("never carries contact details, private details or referees", () => {
    const json = JSON.stringify(ada);
    for (const secret of ["ada@example.com", "2348000000000", "0800", "1990-01-01", "Nigerian", "Secret Referee"]) {
      expect(json).not.toContain(secret);
    }
  });
});

describe("searchCandidates", () => {
  it("explains each match by where the evidence is, and lists what is not shown", () => {
    const [m] = searchCandidates([ada], f({ keywords: ["TypeScript", "Node.js", "payment", "Kubernetes"] }));
    expect(m!.evidence).toEqual([
      { keyword: "TypeScript", where: "listed as a key skill" },
      { keyword: "Node.js", where: "in the role at Paystack-ish Ltd" },
      { keyword: "payment", where: "in the work on project “Payments API”" },
    ]);
    expect(m!.missing).toEqual(["Kubernetes"]);
  });

  it("counts a place typed as a keyword as evidence, not as missing", () => {
    const [m] = searchCandidates([ada], f({ keywords: ["Lagos", "Abuja"] }));
    expect(m!.evidence).toEqual([
      { keyword: "Lagos", where: "based in Lagos, Nigeria" },
      { keyword: "Abuja", where: "project “Payments API” was in Abuja" },
    ]);
    expect(m!.missing).toEqual([]);
  });

  it("matches whole words only", () => {
    expect(searchCandidates([ada], f({ keywords: ["Script"] }))).toEqual([]);
    expect(searchCandidates([ada], f({ keywords: ["Java"] }))).toEqual([]);
  });

  it("applies place, years and open-to-work as hard filters, and says they held", () => {
    expect(searchCandidates([ada], f({ location: "Lagos" }))[0]!.facts).toEqual(["Based in Lagos, Nigeria"]);
    expect(searchCandidates([ada], f({ location: "Abuja" }))[0]!.facts).toEqual(["Has worked in Abuja"]);
    expect(searchCandidates([ada], f({ location: "Kano" }))).toEqual([]);
    expect(searchCandidates([ada], f({ minYears: 7 }))).toEqual([]);
    expect(searchCandidates([ada], f({ minYears: 6 }))).toHaveLength(1);
    const closed = toCandidate("bo", site({ profile: { ...site().profile, availability: "" } }));
    expect(searchCandidates([ada, closed], f({ openOnly: true })).map((m) => m.candidate.slug)).toEqual(["ada"]);
  });

  it("puts more keywords found first, and is stable", () => {
    const bo: Candidate = { ...ada, slug: "bo", name: "Bo", competencies: ["TypeScript"], projects: [], experiences: [], summary: "" };
    const order = (k: string[]) => searchCandidates([bo, ada], f({ keywords: k })).map((m) => m.candidate.slug);
    expect(order(["TypeScript", "PostgreSQL"])).toEqual(["ada", "bo"]);
    expect(order(["TypeScript", "PostgreSQL"])).toEqual(order(["TypeScript", "PostgreSQL"]));
  });

  it("with no filters returns everyone", () => {
    expect(searchCandidates([ada], f())).toHaveLength(1);
  });
});

describe("parsePlainQuery", () => {
  it("turns a sentence into keywords and a minimum of years", () => {
    expect(parsePlainQuery('Find a senior backend developer with 5+ years Node.js and "payment integration"')).toEqual({
      keywords: ["payment integration", "senior", "backend", "developer", "Node.js"],
      location: "",
      minYears: 5,
      openOnly: false,
    });
  });
  it("copes with empty and hostile input", () => {
    expect(parsePlainQuery("")).toEqual(f());
    expect(parsePlainQuery("x".repeat(10_000)).keywords.every((k) => k.length <= 40)).toBe(true);
  });
});

describe("address bar", () => {
  it("round-trips filters and ignores junk", () => {
    const filters = f({ keywords: ["Node.js", "AWS"], location: "Lagos", minYears: 3, openOnly: true });
    expect(filtersFromParams(Object.fromEntries(filtersToParams(filters)))).toEqual(filters);
    expect(filtersFromParams({ years: "-4", open: "yes", k: "" })).toEqual(f());
  });
});
