import type { TestResult } from "@dosinex/shared/code-run";
import { z } from "zod";

export { sameJson, type RunResult, type TestResult } from "@dosinex/shared/code-run";

/*
 * Coding questions (Phase B1–B3). The recruiter writes the task, picks the languages, gives starter code and tests;
 * the person writes one function. Each test calls that function with the test's arguments and compares what it
 * returns with the expected value. Visible tests can be run while answering; hidden tests run only when the answers
 * are submitted. The code itself runs on the API, never in the person's browser or in the web app.
 */

export const LANGS = ["javascript", "typescript", "python"] as const;
export const Lang = z.enum(LANGS);
export type Lang = z.infer<typeof Lang>;

export const LANG_LABEL: Record<Lang, string> = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  python: "Python",
};

/** A JSON value written as text, e.g. `[2, 3]` or `"hello"`. Checked here so a broken test never reaches a run. */
const JsonText = z
  .string()
  .trim()
  .min(1, "Write a value, e.g. 5 or [1, 2]")
  .max(4000)
  .refine((s) => {
    try {
      JSON.parse(s);
      return true;
    } catch {
      return false;
    }
  }, 'Write it as JSON, e.g. [1, 2] or "text"');

export const TestCase = z.object({
  name: z.string().trim().min(1, "Name the test").max(80),
  /** The arguments as a JSON array: `[2, 3]` calls fn(2, 3). */
  args: JsonText.refine((s) => {
    try {
      return Array.isArray(JSON.parse(s));
    } catch {
      return false;
    }
  }, "Arguments are a list, e.g. [2, 3]"),
  expected: JsonText,
  hidden: z.boolean().default(false),
  points: z.number().int().min(0).max(100).default(1),
});
export type TestCase = z.infer<typeof TestCase>;

const Ident = z
  .string()
  .trim()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,40}$/, "Use a plain function name, e.g. totalWithVat");

export const CodeConfig = z.object({
  fn: Ident,
  langs: z.array(Lang).min(1, "Pick at least one language").max(3),
  starter: z.partialRecord(Lang, z.string().max(8000)).default({}),
  tests: z.array(TestCase).min(1, "Add at least one test").max(20),
  /** Per test, in milliseconds. */
  timeoutMs: z.number().int().min(100).max(5000).default(2000),
});
export type CodeConfig = z.infer<typeof CodeConfig>;

export const CodeAnswer = z.object({ code: z.string().max(20000), lang: Lang });
export type CodeAnswer = z.infer<typeof CodeAnswer>;

/** The starter code for a language, or a function stub when the recruiter left it empty. */
export function starterFor(c: Pick<CodeConfig, "fn" | "starter">, lang: Lang): string {
  const given = c.starter[lang];
  if (given && given.trim()) return given;
  if (lang === "python") return `def ${c.fn}(*args):\n    # Write your answer here\n    return None\n`;
  if (lang === "typescript")
    return `function ${c.fn}(...args: unknown[]): unknown {\n  // Write your answer here\n  return null;\n}\n`;
  return `function ${c.fn}(...args) {\n  // Write your answer here\n  return null;\n}\n`;
}

/** The tests a person may run while answering: hidden ones never leave the server. */
export const visibleTests = (c: CodeConfig): TestCase[] => c.tests.filter((t) => !t.hidden);

/**
 * The automatic mark from a full run: the item's points shared by test weight, rounded to two places. A test worth
 * 0 still has to pass but adds nothing. No tests passing is 0.
 */
export function codeMark(itemPoints: number, tests: readonly TestCase[], results: readonly TestResult[]): number {
  const passed = new Set(results.filter((r) => r.pass).map((r) => r.name));
  const weight = tests.reduce((s, t) => s + t.points, 0);
  if (weight === 0) return tests.every((t) => passed.has(t.name)) ? itemPoints : 0;
  const got = tests.reduce((s, t) => s + (passed.has(t.name) ? t.points : 0), 0);
  return Math.round(((itemPoints * got) / weight) * 100) / 100;
}
