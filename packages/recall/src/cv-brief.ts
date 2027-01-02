/*
 * What the desktop card shows about a saved CV before a call: a short summary the person can change, the topics they
 * may be asked about, and the fields and roles that fit. Worked out once per CV and kept with it.
 */
export type CvBrief = {
  summary: string;
  /** Projects, skills and work the CV names, for the person to pick from. At most 12. */
  topics: string[];
  /** Fields of work from the card's list that fit the CV's jobs and the person's past calls, best first. */
  fields: string[];
  /** Job titles the CV names, newest first. */
  roles: string[];
};

/** Words that point to each of the card's standard fields. A field an admin added matches on its own words. */
const FIELD_WORDS: Record<string, string[]> = {
  "AI engineer": ["ai", "llm", "machine learning engineer", "prompt", "genai", "generative", "rag", "agents", "nlp"],
  Frontend: ["frontend", "front-end", "front end", "react", "vue", "angular", "ui engineer", "css", "next.js"],
  "Backend engineer": ["backend", "back-end", "back end", "node", "nestjs", "api", "django", "spring", "golang", "postgres", "microservice"],
  "Full-stack": ["full-stack", "fullstack", "full stack"],
  "Cloud and DevOps": ["devops", "cloud", "aws", "azure", "gcp", "kubernetes", "sre", "terraform", "infrastructure", "platform engineer"],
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
    const own = FIELD_WORDS[field] ?? field.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && w !== "and");
    let s = 0;
    for (const [text, weight] of texts) if (own.some((w) => hasWord(text, w))) s += weight;
    if (s > 0) score.set(field, s);
  }
  const best = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  const near = best.flatMap((f) => NEAR[f] ?? []).filter((f) => fields.includes(f) && !best.includes(f));
  return [...new Set([...best, ...near])].slice(0, 5);
}
