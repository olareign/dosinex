/*
 * What the desktop card shows about a saved CV before a call: a short summary the person can change, the topics they
 * may be asked about, and the fields and roles that fit. Worked out once per CV and kept with it.
 */
import { z } from "zod";

/** What the card keeps from one call to the next. The company is left out on purpose: see migration 0027. */
export const CardDetails = z.object({
  name: z.string().trim().max(120).default(""),
  cvId: z.uuid().nullable().default(null),
  summary: z.string().trim().max(4000).default(""),
  field: z.string().trim().max(60).default(""),
  role: z.string().trim().max(160).default(""),
  job: z.string().trim().max(8000).default(""),
  topics: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  more: z.string().trim().max(1000).default(""),
});
export type CardDetails = z.infer<typeof CardDetails>;
export const JobText = z.object({ job: z.string().trim().max(8000) });

export type CvBrief = {
  /** The person's name as their CV has it, or "". */
  name?: string;
  summary: string;
  /** Projects, skills and work the CV names, for the person to pick from. At most 12. */
  topics: string[];
  /** Fields of work from the card's list that fit the CV's jobs and the person's past calls, best first. */
  fields: string[];
  /** Job titles the CV names, newest first, then the roles of past calls. */
  roles: string[];
  /** Why each field was offered, by its name: the job, the work or the past call it came from. */
  why?: Record<string, string>;
};

/** Words that point to each of the card's standard fields. A field an admin added matches on its own words. */
const FIELD_WORDS: Record<string, string[]> = {
  "AI engineer": ["ai", "llm", "machine learning engineer", "prompt", "genai", "generative", "rag", "agents", "nlp"],
  Frontend: ["frontend", "front-end", "front end", "react", "vue", "angular", "ui engineer", "css", "next.js"],
  "Backend engineer": [
    "backend",
    "back-end",
    "back end",
    "node",
    "nestjs",
    "api",
    "django",
    "spring",
    "golang",
    "postgres",
    "microservice",
  ],
  "Full-stack": ["full-stack", "fullstack", "full stack"],
  "Cloud and DevOps": [
    "devops",
    "cloud",
    "aws",
    "azure",
    "gcp",
    "kubernetes",
    "sre",
    "terraform",
    "infrastructure",
    "platform engineer",
  ],
  "Data and ML": ["data", "analytics", "ml", "machine learning", "scientist", "etl", "pipeline", "spark", "bi"],
  Mobile: ["mobile", "ios", "android", "flutter", "react native", "swift", "kotlin"],
  "Product and design": ["product", "designer", "design", "ux", "ui/ux", "figma", "product manager"],
};
/** Fields that sit next to each other, offered after the ones the CV points to. */
const NEAR: Record<string, string[]> = {
  "Full-stack": ["Backend engineer", "Frontend"],
  "Backend engineer": ["Full-stack", "Cloud and DevOps"],
  Frontend: ["Full-stack", "Mobile"],
  "AI engineer": ["Data and ML", "Backend engineer"],
  "Data and ML": ["AI engineer"],
  "Cloud and DevOps": ["Backend engineer"],
  Mobile: ["Frontend"],
  "Product and design": ["Frontend"],
};

const hasWord = (text: string, word: string) =>
  new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);

const wordsOf = (field: string) =>
  FIELD_WORDS[field] ??
  field
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2 && w !== "and");
/** What a call is called when nobody typed a role. It says nothing about the person's work. */
const NO_ROLE = new Set(["interview", "general", "meeting", "call"]);

/** One plain line for each field: the first thing that points to it, or the field it is close to. */
export function whyFields(
  fields: readonly string[],
  found: readonly { text: string; label: string }[],
): Record<string, string> {
  const why: Record<string, string> = {};
  for (const field of fields) {
    const hit = found.find((f) => wordsOf(field).some((w) => hasWord(f.text.toLowerCase(), w)));
    const near = fields.find((f) => NEAR[f]?.includes(field));
    if (hit) why[field] = hit.label;
    else if (near) why[field] = `Close to ${near}`;
  }
  return why;
}
/** "Planning call with the support team" names a talk, not a role. "Call centre agent" is a role. */
const A_TALK = /\b(call|meeting|chat|sync|catch[- ]?up|stand-?up)(\s+(with|about|for|on)\b|\s*$)/i;
/** Whether a call was named after a role, and not by the word Recall uses when there was none. */
export const isRole = (title: string) =>
  title.trim() !== "" && !NO_ROLE.has(title.trim().toLowerCase()) && !A_TALK.test(title);
/** Adds what past calls say to what a CV says. Read fresh each time, so the latest call always counts. */
export function withCalls(brief: CvBrief, calls: readonly string[], fields: readonly string[]): CvBrief {
  const titles = [...new Set(calls.map((c) => c.trim()))].filter(isRole);
  const known = new Set(brief.roles.map((r) => r.toLowerCase()));
  const called = titles.filter((t) =>
    fields.some((f) => f !== "General" && wordsOf(f).some((w) => hasWord(t.toLowerCase(), w))),
  );
  const more = fields.filter(
    (f) => f !== "General" && called.some((t) => wordsOf(f).some((w) => hasWord(t.toLowerCase(), w))),
  );
  // What the CV or a call points to comes before fields that are only close to those.
  const close = (f: string) => brief.why?.[f]?.startsWith("Close to ") === true && !more.includes(f);
  const all = [...new Set([...brief.fields.filter((f) => !close(f)), ...more, ...brief.fields])].slice(0, 5);
  const why = { ...brief.why };
  for (const f of more) if (!why[f] || why[f].startsWith("Close to ")) why[f] = "Your role on a past call";
  return {
    ...brief,
    fields: all,
    why: Object.fromEntries(all.flatMap((f) => (why[f] ? [[f, why[f]]] : []))),
    roles: [...brief.roles, ...titles.filter((t) => !known.has(t.toLowerCase()))].slice(0, 6),
  };
}

/**
 * The fields that fit, from the CV's jobs (counted twice), its other words and the titles of past calls. Only fields
 * on the card's list come back, best first, then their near fields. "General" is never guessed: it is the default.
 */
export function guessFields(jobs: string[], words: string[], calls: string[], fields: readonly string[]): string[] {
  const score = new Map<string, number>();
  const texts: [string, number][] = [
    ...jobs.map((t): [string, number] => [t.toLowerCase(), 3]),
    ...calls.map((t): [string, number] => [t.toLowerCase(), 2]),
    ...words.map((t): [string, number] => [t.toLowerCase(), 1]),
  ];
  for (const field of fields) {
    if (field === "General") continue;
    const own = wordsOf(field);
    let s = 0;
    for (const [text, weight] of texts) if (own.some((w) => hasWord(text, w))) s += weight;
    if (s > 0) score.set(field, s);
  }
  const best = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  const near = best.flatMap((f) => NEAR[f] ?? []).filter((f) => fields.includes(f) && !best.includes(f));
  return [...new Set([...best, ...near])].slice(0, 5);
}

const NOT_A_NAME =
  /\b(curriculum|vitae|resume|résumé|cv|profile|summary|contact|engineer|developer|manager|designer|analyst|experience|address|page)\b/i;
/** The name at the top of a CV: two to four words that start with a capital, in its first lines. "" when unsure. */
export function nameOn(words: string): string {
  const top = words
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);
  for (const line of top) {
    const parts = line.split(/\s+/);
    if (parts.length < 2 || parts.length > 4 || NOT_A_NAME.test(line)) continue;
    if (!parts.every((w) => /^\p{Lu}[\p{L}'’.-]*$/u.test(w))) continue;
    return parts.map((w) => (w.length > 2 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");
  }
  return "";
}

/** Without the AI: the tools a job names (Node.js, PostgreSQL, CI/CD) and its short duties, in the job's own words. */
export function jobTopics(job: string): string[] {
  const out: string[] = [];
  for (const raw of job.split(/\r?\n/)) {
    const line = raw
      .replace(/^[\s•*–-]+/, "")
      .replace(/[.;:]+$/, "")
      .trim();
    if (!line) continue;
    const listed = line.match(/^(?:skills|tools|technologies|stack|requirements)\s*[:-]\s*(.+)$/i);
    if (listed) out.push(...listed[1]!.split(/[,;|]/).map((x) => x.trim()));
    else if (/^[\s•*–-]/.test(raw) && line.split(" ").length <= 5) out.push(line);
    else
      out.push(...(line.match(/\b(?:[A-Z][a-z]+\.js|[A-Z][a-z]+[A-Z][A-Za-z]*|[A-Z]{2,}(?:\/[A-Z]{2,})?)\b/g) ?? []));
  }
  const seen = new Set<string>();
  return out
    .filter((t) => t.length > 1 && t.length <= 60 && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()))
    .slice(0, 8);
}

/** Topics from both: what the CV and the job share comes first, then the rest of the job, then the rest of the CV. */
export function joinTopics(cv: readonly string[], job: readonly string[]): string[] {
  const like = (a: string, b: string) =>
    a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());
  const shared = cv.filter((c) => job.some((j) => like(c, j)));
  const asked = job.filter((j) => !shared.some((c) => like(c, j))).slice(0, 7);
  return [...shared, ...asked, ...cv.filter((c) => !shared.includes(c))].slice(0, 14);
}
