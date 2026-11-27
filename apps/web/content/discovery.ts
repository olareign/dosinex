import { z } from "zod";
import type { Site } from "./schemas";

/*
 * Talent search. A recruiter's request becomes a few plain filters (keywords, a place, a minimum of years, open to
 * work); each published, opted-in page is matched against them, and every match says *why*, quoting where on the page
 * the evidence is, and what was asked for but not shown. No hidden score decides who appears.
 *
 * Pure and free of React or server code, so the search page, the AI sourcing assistant and the tests share it.
 */

export const SearchFilters = z.object({
  keywords: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  location: z.string().trim().max(80).default(""),
  minYears: z.number().int().min(0).max(70).nullable().default(null),
  openOnly: z.boolean().default(false),
});
export type SearchFilters = z.infer<typeof SearchFilters>;

/** What a recruiter may see about a professional: the public page minus contact details and anything private. */
export type Candidate = {
  slug: string;
  name: string;
  headline: string;
  summary: string;
  location: string;
  yearsExperience: number;
  availability: string;
  avatar?: string;
  competencies: string[];
  experiences: { role: string; company: string; years: string; notes: string }[];
  projects: { id: string; title: string; role: string; location: string; years: string; scope: string; status: string }[];
  certifications: { title: string; issuer: string; year: number }[];
  education: { qualification: string; institution: string; years: string }[];
};

const span = (from: number, to?: number) => (to === undefined ? `${from}–present` : from === to ? `${from}` : `${from}–${to}`);

/** Builds the recruiter-facing view. Never includes email, phone, WhatsApp, private details or referees. */
export function toCandidate(slug: string, site: Site): Candidate {
  const p = site.profile;
  return {
    slug,
    name: p.name,
    headline: p.headline,
    summary: p.summary,
    location: p.location,
    yearsExperience: p.yearsExperience,
    availability: p.availability ?? "",
    ...(p.avatar ? { avatar: p.avatar } : {}),
    competencies: site.competencies,
    experiences: site.experiences.map((e) => ({
      role: e.role,
      company: e.company,
      years: span(e.startYear, e.endYear),
      notes: e.notes ?? "",
    })),
    projects: site.projects.map((pr) => ({
      id: pr.id,
      title: pr.title,
      role: pr.role,
      location: pr.location,
      years: span(pr.startYear, pr.endYear),
      scope: pr.scope,
      status: pr.status,
    })),
    certifications: site.certifications.map((c) => ({ title: c.title, issuer: c.issuer, year: c.year })),
    education: site.education.map((e) => ({
      qualification: e.qualification,
      institution: e.institution,
      years: span(e.startYear, e.endYear),
    })),
  };
}

/** Lower case, punctuation other than . + # turned into spaces, so "Node.js", "C#" and "C++" still match. */
const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9.+#]+/g, " ").trim()} `;
/** Whole words only: "java" must not match "javascript", "go" must not match "google". */
const has = (text: string, keyword: string) => norm(text).includes(` ${norm(keyword).trim()} `);

export type Evidence = { keyword: string; where: string };
export type Match = {
  candidate: Candidate;
  /** One line per keyword found: where on the page it appears (the strongest place). */
  evidence: Evidence[];
  /** Keywords asked for that the page does not show. Not a judgement: it may just not be written down. */
  missing: string[];
  /** Other filters that held: "Based in Lagos", "8 years of experience", "Open to work". */
  facts: string[];
};

type Place = { weight: number; where: string; text: string };

function places(c: Candidate): Place[] {
  return [
    ...c.competencies.map((s) => ({ weight: 5, where: "listed as a key skill", text: s })),
    { weight: 4, where: "in the headline", text: c.headline },
    ...c.projects.flatMap((p) => [
      { weight: 4, where: `in project “${p.title}” (${p.years})`, text: `${p.title} ${p.role}` },
      { weight: 3, where: `in the work on project “${p.title}”`, text: p.scope },
    ]),
    ...c.experiences.flatMap((e) => [
      { weight: 4, where: `as ${e.role} at ${e.company} (${e.years})`, text: e.role },
      { weight: 3, where: `in the role at ${e.company}`, text: e.notes },
    ]),
    ...c.certifications.map((x) => ({ weight: 3, where: `certificate: ${x.title}, ${x.issuer} (${x.year})`, text: x.title })),
    { weight: 2, where: "in the summary", text: c.summary },
    // A place typed as a keyword ("developer in Lagos") is evidence too, not something missing.
    { weight: 3, where: `based in ${c.location}`, text: c.location },
    ...c.projects.map((p) => ({ weight: 2, where: `project “${p.title}” was in ${p.location}`, text: p.location })),
    ...c.education.map((e) => ({ weight: 1, where: `${e.qualification}, ${e.institution}`, text: e.qualification })),
  ];
}

/** Matches one candidate. Null when a hard filter fails, or keywords were given and none appear. */
export function matchCandidate(c: Candidate, f: SearchFilters): (Match & { score: number }) | null {
  const facts: string[] = [];
  if (f.location) {
    const where = [c.location, ...c.projects.map((p) => p.location)].find((l) => has(l, f.location));
    if (!where) return null;
    facts.push(has(c.location, f.location) ? `Based in ${c.location}` : `Has worked in ${where}`);
  }
  if (f.minYears !== null) {
    if (c.yearsExperience < f.minYears) return null;
    facts.push(`${c.yearsExperience} years of experience`);
  }
  if (f.openOnly) {
    if (!c.availability.trim()) return null;
    facts.push(`Availability: ${c.availability}`);
  }

  const all = places(c);
  const evidence: Evidence[] = [];
  const missing: string[] = [];
  let score = 0;
  for (const keyword of uniq(f.keywords)) {
    const found = all.filter((p) => p.text && has(p.text, keyword)).sort((a, b) => b.weight - a.weight);
    if (found.length === 0) {
      missing.push(keyword);
      continue;
    }
    evidence.push({ keyword, where: found[0]!.where });
    // Strongest place counts in full; each further place adds a little, so depth of evidence breaks ties.
    score += found[0]!.weight + Math.min(found.length - 1, 4);
  }
  if (f.keywords.length > 0 && evidence.length === 0) return null;
  return { candidate: c, evidence, missing, facts, score };
}

const uniq = (list: string[]) => [...new Map(list.map((k) => [k.toLowerCase(), k])).values()];

/**
 * Everyone who matches, most keywords found first, then the stronger evidence, then the more complete page (more
 * projects), then name, so the same search always returns the same order.
 */
export function searchCandidates(candidates: readonly Candidate[], filters: SearchFilters): Match[] {
  return candidates
    .map((c) => matchCandidate(c, filters))
    .filter((m): m is Match & { score: number } => m !== null)
    .sort(
      (a, b) =>
        b.evidence.length - a.evidence.length ||
        b.score - a.score ||
        b.candidate.projects.length - a.candidate.projects.length ||
        a.candidate.name.localeCompare(b.candidate.name),
    )
    .map((m) => ({ candidate: m.candidate, evidence: m.evidence, missing: m.missing, facts: m.facts }));
}

/** Words that carry no meaning in a search like "find me a senior backend developer in Lagos". */
const STOP = new Set(
  "a an and or the for with in at of to on from who has have is are be someone somebody person people find me looking need want hire hiring candidate candidates experience experienced years year yrs plus".split(
    " ",
  ),
);

/**
 * The plain fallback when the AI assistant is off: "backend developer Node.js Lagos 5 years" becomes keywords, a
 * minimum of years when a number is followed by "year(s)", and quoted phrases stay whole.
 */
export function parsePlainQuery(text: string): SearchFilters {
  const raw = text.slice(0, 400);
  const years = raw.match(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  const quoted = [...raw.matchAll(/"([^"]{1,40})"/g)].map((m) => m[1]!.trim());
  const rest = raw
    .replace(/"[^"]*"/g, " ")
    .replace(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)/gi, " ")
    .split(/[\s,;]+/)
    .map((w) => w.replace(/^[^a-z0-9#+.]+|[^a-z0-9#+]+$/gi, ""))
    .filter((w) => w.length > 1 && w.length <= 40 && !STOP.has(w.toLowerCase()));
  return SearchFilters.parse({
    keywords: uniq([...quoted, ...rest]).slice(0, 12),
    minYears: years ? Math.min(Number(years[1]), 70) : null,
  });
}

/** Search filters to and from the address bar, so a search can be bookmarked, shared and reloaded. */
export function filtersFromParams(params: Record<string, string | string[] | undefined>): SearchFilters {
  const one = (k: string) => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const years = Number.parseInt(one("years"), 10);
  const parsed = SearchFilters.safeParse({
    keywords: one("k")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12)
      .map((s) => s.slice(0, 40)),
    location: one("place").slice(0, 80),
    minYears: Number.isFinite(years) && years >= 0 ? Math.min(years, 70) : null,
    openOnly: one("open") === "1",
  });
  return parsed.success ? parsed.data : SearchFilters.parse({});
}

export function filtersToParams(f: SearchFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.keywords.length) p.set("k", f.keywords.join(","));
  if (f.location) p.set("place", f.location);
  if (f.minYears !== null) p.set("years", String(f.minYears));
  if (f.openOnly) p.set("open", "1");
  return p;
}

export const isEmptySearch = (f: SearchFilters) =>
  f.keywords.length === 0 && !f.location && f.minYears === null && !f.openOnly;
