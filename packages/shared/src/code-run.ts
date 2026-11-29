/*
 * What the web app and the API agree on about running code (Phase B2): the request, the result, and the one rule for
 * "the function returned the expected value". The API runs the code; the web app shows the result and gives the mark.
 */

export type RunLang = "javascript" | "typescript" | "python";

export type RunTest = { name: string; args: string; expected: string; hidden: boolean };

export type RunRequest = { lang: RunLang; code: string; fn: string; tests: RunTest[]; timeoutMs: number };

/** One test's outcome. `got` is the returned value as JSON text; `error` is set when it threw or timed out. */
export type TestResult = { name: string; pass: boolean; got: string; error: string; ms: number; hidden: boolean };

/** `error` is for a problem with the whole run (it would not compile, the language is unavailable). */
export type RunResult = { results: TestResult[]; logs: string[]; error: string };

/** Deep equality on JSON values. Numbers within 1e-9 are equal, so 0.1 + 0.2 passes a test expecting 0.3. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-9;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameJson(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    return (
      ka.length === kb.length &&
      ka.every((k, i) => k === kb[i] && sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
    );
  }
  return false;
}

/** Keeps logs and values readable and small: at most `max` characters, with a note when cut. */
export const clip = (s: string, max = 2000): string => (s.length > max ? `${s.slice(0, max)}… (cut)` : s);
