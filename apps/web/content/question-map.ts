/*
 * How a long list of questions is shown: in groups the person can take in at a glance. Sections when the recruiter
 * named them; otherwise blocks of ten ("1–10", "11–20"), so 40 questions read as four small grids, not one wall.
 */

export type MapFilter = "all" | "todo" | "flagged";

export type MapQuestion = { id: string; section: string; answered: boolean; flagged: boolean };

export type MapGroup = {
  label: string;
  /** Positions in the full list (0-based), so numbers stay the ones the person sees on the question. */
  items: { index: number; q: MapQuestion }[];
  answered: number;
  total: number;
};

export const BLOCK = 10;

/** Groups for the map. A filter hides questions, never renumbers them; groups with nothing left are dropped. */
export function questionGroups(questions: readonly MapQuestion[], filter: MapFilter = "all"): MapGroup[] {
  const named = questions.some((q) => q.section.trim());
  const keyOf = (q: MapQuestion, i: number) => {
    if (named) return q.section.trim() || "Other questions";
    const from = Math.floor(i / BLOCK) * BLOCK + 1;
    return `Questions ${from}–${Math.min(from + BLOCK - 1, questions.length)}`;
  };
  const groups = new Map<string, MapGroup>();
  questions.forEach((q, index) => {
    const label = keyOf(q, index);
    let g = groups.get(label);
    if (!g) {
      g = { label, items: [], answered: 0, total: 0 };
      groups.set(label, g);
    }
    g.total += 1;
    if (q.answered) g.answered += 1;
    const shown = filter === "all" || (filter === "todo" ? !q.answered : q.flagged);
    if (shown) g.items.push({ index, q });
  });
  return [...groups.values()].filter((g) => g.items.length > 0);
}

/** "4, 9 and 12": question numbers in words, for the submit check. Long lists end "and 6 more". */
export function numberList(indexes: readonly number[], max = 6): string {
  const n = indexes.map((i) => String(i + 1));
  if (n.length <= 1) return n.join("");
  if (n.length > max) return `${n.slice(0, max).join(", ")} and ${n.length - max} more`;
  return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}
