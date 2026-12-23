import { type Part, PARTS } from "./contracts.js";

/* Reading a spoken answer without an AI: which parts of a story are there, and where the time went. */

export const sentences = (text: string) =>
  (text.match(/[^.!?\n]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => /\w/.test(s));
export const DID =
  /\bI\s+(?:(?:then|also|first|quickly|personally)\s+)?(?!am\b|was\b|think\b|feel\b|had\b|learn|have\b|would\b|will\b|can\b|do\b|want|need)(?:[a-z]+ed|built|wrote|led|made|found|ran|set|put|cut|took|gave|told|sent|chose|began|spoke|kept|drew|held|taught|brought|split|got|went|met|saw)\b/i;
export const PART_SIGNS: Record<Part, RegExp> = {
  problem:
    /\b(problem|issue|fail\w*|broke\w*|broken|slow\w*|wrong|twice|crash\w*|bug|risk\w*|behind|late|lost|losing|complain\w*|need\w*|because|missing|confus\w*|stuck|deadline|disagree\w*|before)\b/i,
  did: DID,
  result:
    /\d+\s*%|\b(result\w*|reduc\w*|increas\w*|fell|rose|saved|grew|doubled|halved|dropped|improv\w*|has not happened|never happened|on time|launched|finished|fixed|solved|in the end|now)\b/i,
  after:
    /\b(learn\w*|since then|next time|from then|after that|these days|changed how|would do differently|on purpose|every time)\b/i,
};
export const coveredIn = (text: string): Part[] => PARTS.filter((p) => PART_SIGNS[p].test(text));

export type Stretch = { part: "scene" | "did" | "result"; seconds: number };
/** Roughly how the time was spent, from how many words went on each part. Neighbouring parts are joined. */
export function timeSpent(text: string, seconds: number): Stretch[] {
  const parts = sentences(text).map((s) => ({
    part:
      PART_SIGNS.after.test(s) || /\d+\s*%|has not happened|result|in the end/i.test(s)
        ? ("result" as const)
        : DID.test(s)
          ? ("did" as const)
          : ("scene" as const),
    words: s.split(/\s+/).length,
  }));
  const total = parts.reduce((n, p) => n + p.words, 0);
  if (!total || seconds < 5) return [];
  return (["scene", "did", "result"] as const)
    .map((part) => ({
      part,
      seconds: Math.round((parts.filter((p) => p.part === part).reduce((n, p) => n + p.words, 0) / total) * seconds),
    }))
    .filter((p) => p.seconds > 0);
}
