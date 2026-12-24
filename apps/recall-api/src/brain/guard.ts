import { CueCard, Feedback, ITEM_KINDS, PARTS } from "@dosinex/recall";
import type { FeedbackInput, FeedbackResult, NewQuestion, QuestionInput, SortedItem } from "./brain.js";

/*
 * What an AI answered is a suggestion until it has been through here. Nothing that is not in the person's own words
 * gets past: unknown ids, quotes they never said, and numbers or names that appear nowhere in the source.
 */

const FIGURE = /\d[\d,.]*\d|\d/g;
const figures = (t: string) => (t.match(FIGURE) ?? []).map((f) => f.replace(/,/g, ""));
/** Figures in `text` that the source never mentions. */
export function newFigures(text: string, source: string): string[] {
  const known = new Set(figures(source));
  return [...new Set(figures(text).filter((f) => !known.has(f)))];
}
/** Capitalised words (names of companies, tools, people) that the source never mentions. The first word of a sentence
 * always has a capital, so it says nothing. */
export function newNames(text: string, source: string): string[] {
  const low = source.toLowerCase();
  return [...text.matchAll(/(?<=[^\s.!?:;…"”]\s)([A-Z][A-Za-z0-9+#]+)/g)]
    .map((m) => m[1]!)
    .filter((w) => !low.includes(w.toLowerCase()));
}
const onlyFrom = (text: string, source: string) => !newFigures(text, source).length && !newNames(text, source).length;
const cut = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

export function checkSorted(items: SortedItem[], source: string): (SortedItem & { invented: string[] })[] {
  return items
    .filter((i) => ITEM_KINDS.includes(i.kind) && i.title.trim())
    .slice(0, 200)
    .map((i) => {
      const item = {
        ...i,
        title: cut(i.title, 200),
        body: i.body.trim().slice(0, 4000),
        organisation: cut(i.organisation, 160),
        period: cut(i.period, 60),
      };
      return {
        ...item,
        invented: newFigures([item.title, item.body, item.organisation, item.period].join(" "), source),
      };
    });
}

export function checkQuestions(list: NewQuestion[], input: QuestionInput): NewQuestion[] {
  const ids = new Set(input.items.map((i) => i.id));
  const seen = new Set<string>();
  return list.flatMap((q) => {
    const text = cut(q.text, 400);
    if (!text || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    const itemId = q.itemId && ids.has(q.itemId) ? q.itemId : null;
    return [
      {
        text,
        itemId,
        approach: itemId
          ? []
          : q.approach
              .map((a) => cut(a, 240))
              .filter(Boolean)
              .slice(0, 3),
      },
    ];
  });
}

export function checkFeedback(f: FeedbackResult, input: FeedbackInput): FeedbackResult {
  const said = input.answer.replace(/\s+/g, " ");
  const memory = input.item ? `${input.item.title} ${input.item.body} ${input.item.organisation}` : "";
  const source = `${said} ${memory} ${input.question} ${input.jobTitle}`;
  const safe = (t: { title: string; detail: string }) => ({
    title: cut(t.title, 120),
    detail: onlyFrom(t.detail, source) ? cut(t.detail, 500) : "",
  });
  return {
    ...Feedback.parse({
      headline: cut(f.headline, 120),
      covered: PARTS.filter((p) => f.covered.includes(p)),
      keep: safe(f.keep),
      change: safe(f.change),
      better: onlyFrom(f.better, source) ? cut(f.better, 900) : "",
      leftOut: memory
        ? f.leftOut
            .map((l) => cut(l, 240))
            .filter((l) => l && onlyFrom(l, memory))
            .slice(0, 3)
        : [],
      strongest: f.strongest
        .map((s) => cut(s, 240))
        .filter((s) => s && said.includes(s))
        .slice(0, 3),
    }),
    followUp: f.followUp ? cut(f.followUp, 300) || null : null,
  };
}

const EMPTY: FeedbackResult = {
  headline: "",
  covered: [],
  keep: { title: "", detail: "" },
  change: { title: "", detail: "" },
  better: "",
  leftOut: [],
  strongest: [],
  followUp: null,
};
/** The finished pieces of feedback that is still being written, through the same checks as the whole. */
export function checkPart(part: Partial<Feedback>, input: FeedbackInput): Partial<Feedback> {
  const checked = checkFeedback({ ...EMPTY, ...part, followUp: null }, input);
  return Object.fromEntries(Object.entries(checked).filter(([k]) => k in part && k !== "followUp"));
}

export function checkCues(cards: CueCard[], source: string): CueCard[] {
  return cards
    .flatMap((c) => {
      if (!onlyFrom(c.words, source)) return [];
      const card = CueCard.safeParse({
        label: cut(c.label, 40),
        words: cut(c.words, 80),
        details: c.details
          .map((d) => cut(d, 140))
          .filter((d) => d && onlyFrom(d, source))
          .slice(0, 4),
      });
      return card.success ? [card.data] : [];
    })
    .slice(0, 5);
}
