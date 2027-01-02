// A copy of woven() in packages/recall/src/talk.ts. The card is bundled on its own, and importing the value from the
// package would split it into a shared file the card cannot load. Keep the two the same.
import type { CallLine, CallMoment, Talk } from "@dosinex/recall";

export type TalkEntry = { line: CallLine } | { moment: CallMoment };
const wordsOf = (t: string) => new Set(t.toLowerCase().match(/[\p{L}\p{N}']{3,}/gu) ?? []);

/**
 * The conversation with each suggestion under the question it answered. A question is found by its words, since the
 * AI writes it more clearly than it was heard; without a match the time decides.
 */
export function woven(talk: Talk, moments: CallMoment[], began: string): TalkEntry[] {
  const lines = talk.lines.map((l): CallLine =>
    !talk.swapped || l.who === "room" ? l : { ...l, who: l.who === "me" ? "them" : "me" },
  );
  const after = new Map<number, CallMoment[]>();
  let from = 0;
  for (const m of moments) {
    const asked = wordsOf(m.question);
    let best = -1;
    let fit = 0.5;
    lines.forEach((l, i) => {
      if (i < from) return;
      const said = wordsOf(l.text);
      const share = [...asked].filter((w) => said.has(w)).length / (asked.size || 1);
      if (share > fit) [best, fit] = [i, share];
    });
    if (best < 0) {
      const at = (Date.parse(m.createdAt) - Date.parse(began)) / 1000;
      best = Math.max(
        from,
        lines.reduce((last, l, i) => ((l.at ?? 0) <= at ? i : last), -1),
      );
    }
    from = best;
    after.set(best, [...(after.get(best) ?? []), m]);
  }
  return lines.flatMap((line, i): TalkEntry[] => [{ line }, ...(after.get(i) ?? []).map((moment) => ({ moment }))]);
}
