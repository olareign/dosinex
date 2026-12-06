import { cleanName, type ImportedCv } from "./parse";

/*
 * The guardrails around AI reading a CV. The AI only sorts what is written into the right boxes; these rules make sure
 * that is all it did:
 *   - redact: email addresses, phone numbers and links never leave the server; our own code reads them instead.
 *   - grounded: every value the AI returns must be found in the CV's own text, or it is dropped. It can sort, never
 *     invent.
 *   - merge: the AI's answer and the rule-based reading are combined, impossible values are refused (a location that is
 *     the person's name, a year that is not a year), and every box worth a second look is marked for the review screen.
 * Pure functions, no network: the calls themselves are in ./ai.ts.
 */

/** What the AI fills in. No email or phone: those are taken out before the text goes and read by our own code. */
export type AiCv = {
  name: string;
  headline: string;
  location: string;
  summary: string;
  experiences: { role: string; company: string; startYear: string; endYear: string; notes: string }[];
  education: { qualification: string; institution: string; startYear: string; endYear: string }[];
  certifications: { title: string; issuer: string; year: string }[];
};

/** Reading a PDF that is only pictures also returns the contact details, because nothing could be taken out first. */
export type AiCvWhole = AiCv & { email: string; phone: string };

/** Where the boxes were filled from, so the review screen can say so. */
export type ImportSource = "ai" | "rules" | "image";

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin|github|behance|dribbble)\.com\/\S*/gi;
const YEAR_RANGE = /^(?:19|20)\d{2}\s*[-–—]\s*(?:19|20)\d{2}$/;

/**
 * The CV text with contact details replaced by markers. A run of digits only counts as a phone number when it has the
 * shape of one (ten or more digits, or a leading + or 0), so "2017 - 2021" is never mistaken for a number to hide.
 */
export function redact(text: string): string {
  return text
    .replace(EMAIL, "[email]")
    .replace(LINK, "[link]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, (m) => {
      const digits = m.replace(/\D/g, "");
      if (YEAR_RANGE.test(m.trim())) return m;
      return digits.length >= 10 || /^\s*[+0]/.test(m) ? "[phone]" : m;
    });
}

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * A check that a value is really in the CV: the whole value appears (spacing and punctuation aside), or nearly all of
 * its words do (an AI may reorder "OKONKWO, Emeka" or join words a design spread out). Anything else was made up.
 */
export function groundedIn(source: string): (value: string) => boolean {
  const text = norm(source);
  const squashed = text.replace(/ /g, "");
  const words = new Set(text.split(" "));
  return (value: string) => {
    const v = norm(value);
    if (!v) return true;
    if (squashed.includes(v.replace(/ /g, ""))) return true;
    const tokens = v.split(" ").filter((t) => t.length > 1 || /\d/.test(t));
    if (tokens.length === 0) return true;
    // A word counts when it is a word of the CV; a longer one may also be inside run-together text ("BACKENDENGINEER").
    const found = tokens.filter((t) => words.has(t) || (t.length >= 5 && squashed.includes(t))).length;
    return tokens.length <= 3 ? found === tokens.length : found / tokens.length >= 0.85;
  };
}

const sameText = (a: string, b: string) => norm(a) === norm(b);
const isYear = (s: string, now: Date) => /^\d{4}$/.test(s) && Number(s) >= 1950 && Number(s) <= now.getFullYear() + 1;

/** Years of experience from the earliest start year, the same rule the rule-based reader uses. */
export function yearsFrom(starts: readonly string[], now: Date): string {
  const ys = starts.map(Number).filter((y) => y >= 1950);
  if (!ys.length) return "";
  const years = Math.min(70, Math.max(0, now.getFullYear() - Math.min(...ys)));
  return years > 0 ? String(years) : "";
}

export type Merged = { cv: ImportedCv; checks: string[]; source: ImportSource };

/**
 * One answer from the rule-based reading and the AI's (when there is one). `sourceText` is the CV's text, used to check
 * the AI did not invent anything; it is null when the PDF was only pictures and there is no text to check against.
 */
export function mergeCv(
  rules: ImportedCv,
  ai: AiCv | AiCvWhole | null,
  sourceText: string | null,
  now: Date = new Date(),
): Merged {
  const checks = new Set<string>();
  const source: ImportSource = !ai ? "rules" : sourceText === null ? "image" : "ai";
  const real = sourceText === null ? () => true : groundedIn(sourceText);
  const keep = (v: string | undefined) => {
    const t = (v ?? "").replace(/\s+/g, " ").trim();
    return t && real(t) ? t : "";
  };
  const year = (v: string | undefined) => {
    const t = keep(v);
    return isYear(t, now) ? t : "";
  };

  // ── Details: the AI's value when it is real and passes its check, else the rules'; a disagreement is worth a look.
  const pick = (key: "name" | "headline" | "location" | "summary", ok: (v: string) => boolean = () => true) => {
    const fromAi = ai ? keep(ai[key]) : "";
    const fromRules = ok(rules[key]) ? rules[key] : "";
    if (fromAi && !ok(fromAi)) {
      // The AI put something impossible here (the name as the location): the rules' value, and a flag.
      checks.add(key);
      return fromRules;
    }
    if (ai && fromAi && fromRules && !sameText(fromAi, fromRules) && key !== "summary") checks.add(key);
    if (ai && !fromAi && fromRules) checks.add(key);
    if (!fromAi && !fromRules && rules[key]) checks.add(key);
    return fromAi || fromRules;
  };
  let name = pick("name");
  // A name as the AI copied it may still carry a title or be in capitals; the same cleaning applies.
  name = cleanName(name) || name;
  const nameWords = norm(name).split(" ").filter(Boolean);
  /** The name in another box: the same text, or every word of the name and nothing else. */
  const isTheName = (v: string) => {
    if (!name || !v) return false;
    const words = new Set(norm(v).split(" ").filter(Boolean));
    return sameText(v, name) || (nameWords.every((w) => words.has(w)) && words.size <= nameWords.length + 1);
  };
  let headline = pick("headline", (v) => !isTheName(v));
  const location = pick("location", (v) => !isTheName(v));
  const summary = pick("summary");

  if (name && !cleanName(name)) checks.add("name");
  if (name.length > 120) name = name.slice(0, 120);
  if (headline.length > 80) {
    headline = headline.slice(0, 80);
    checks.add("headline");
  }

  // ── Contact details are read by our own code; only a picture-only CV takes them from the AI.
  let email = rules.email;
  let phone = rules.phone;
  if (ai && "email" in ai && sourceText === null) {
    email ||= /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ai.email.trim()) ? ai.email.trim() : "";
    phone ||= ai.phone.replace(/\D/g, "").length >= 8 ? ai.phone.trim() : "";
  }

  // ── Lists: the AI's when it found any real entries, else the rules'.
  const aiExperiences = (ai?.experiences ?? [])
    .map((e) => ({
      role: keep(e.role).slice(0, 120),
      company: keep(e.company).slice(0, 120),
      startYear: year(e.startYear),
      endYear: year(e.endYear),
      notes: keep(e.notes).slice(0, 1000),
    }))
    .filter((e) => e.role || e.company);
  const experiences = aiExperiences.length ? aiExperiences : rules.experiences;
  experiences.forEach((e, i) => {
    if (!e.role || !e.company || !e.startYear) checks.add(`experiences.${i}`);
    if (e.startYear && e.endYear && Number(e.endYear) < Number(e.startYear)) {
      [e.startYear, e.endYear] = [e.endYear, e.startYear];
      checks.add(`experiences.${i}`);
    }
  });

  const aiEducation = (ai?.education ?? [])
    .map((e) => ({
      qualification: keep(e.qualification).slice(0, 120),
      institution: keep(e.institution).slice(0, 160),
      startYear: year(e.startYear),
      endYear: year(e.endYear),
    }))
    .filter((e) => e.qualification || e.institution);
  const education = aiEducation.length ? aiEducation : rules.education;
  education.forEach((e, i) => {
    if (!e.qualification || !e.institution) checks.add(`education.${i}`);
    if (e.startYear && e.endYear && Number(e.endYear) < Number(e.startYear)) {
      [e.startYear, e.endYear] = [e.endYear, e.startYear];
      checks.add(`education.${i}`);
    }
  });

  const aiCerts = (ai?.certifications ?? [])
    .map((c) => ({ title: keep(c.title).slice(0, 160), issuer: keep(c.issuer).slice(0, 160), year: year(c.year) }))
    .filter((c) => c.title.length >= 2);
  const certifications = aiCerts.length ? aiCerts : rules.certifications;

  // A picture-only CV was not checked against text, so every detail box asks for a look.
  if (source === "image") for (const k of ["name", "headline", "location", "phone"] as const) checks.add(k);

  return {
    cv: {
      name,
      headline,
      email,
      phone,
      location,
      summary: summary.slice(0, 1200),
      yearsExperience: yearsFrom(
        experiences.map((e) => e.startYear),
        now,
      ),
      experiences,
      education,
      certifications,
    },
    checks: [...checks],
    source,
  };
}
