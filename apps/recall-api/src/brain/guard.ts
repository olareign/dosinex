import {
  type CallHelp,
  CueCard,
  DID,
  Feedback,
  ITEM_KINDS,
  languageName,
  PARTS,
  type Remarks,
  sentences,
} from "@dosinex/recall";
import type {
  FeedbackInput,
  FeedbackResult,
  HelpAsk,
  KnownItem,
  NewQuestion,
  QuestionInput,
  RemarksAsk,
  SortedItem,
} from "./brain.js";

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
/** Ways of claiming experience that DID, made for real stories, lets through. */
const CLAIMS =
  /\bI(?:['’]ve| have)\s+(?:(?:also|often|always|already|recently|previously)\s+)?(?:[a-z]+ed|built|done|led|run|made|written|been|seen|set|taught)\b|\b(?:in|at|on|from) my (?:last|previous|current|old|first) (?:job|role|company|team|project|work)\b|\bwhen I (?:was|worked)\b/i;
/** True when words for something outside the person's memory would have them say they did it. */
const claims = (text: string) => DID.test(text) || CLAIMS.test(text);
const cut = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);
/** A new sentence starts after a space, so "Node.js" and "99.9%" stay whole. */
const spoken = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/);
/** The answer without the sentences that may not be said. One bad sentence never costs the person the whole answer. */
const keep = (text: string, max: number, ok: (sentence: string) => boolean) =>
  cut(
    spoken(text)
      .filter((s) => s && ok(s))
      .join(" "),
    max,
  );
/** Something to say when no sentence was left: the points, one after the other. */
const fromPoints = (points: string[]) => points.map((p) => p.replace(/[.!?]*$/, ".")).join(" ");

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
  return list.flatMap((q): NewQuestion[] => {
    const text = cut(q.text, 400);
    if (!text || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    if (q.itemId && ids.has(q.itemId)) return [{ text, itemId: q.itemId, approach: [], say: "" }];
    const approach = q.approach
      .map((a) => cut(a, 240))
      .filter((a) => a && !claims(a))
      .slice(0, 3);
    return [{ text, itemId: null, approach, say: keep(q.say, 1200, (s) => !claims(s)) || fromPoints(approach) }];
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
    followUpSay: keep(f.followUpSay, 900, (s) => onlyFrom(s, `${source} ${f.followUp ?? ""}`)),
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
  followUpSay: "",
};
/** The finished pieces of feedback that is still being written, through the same checks as the whole. */
export function checkPart(part: Partial<Feedback>, input: FeedbackInput): Partial<Feedback> {
  const checked = checkFeedback({ ...EMPTY, ...part, followUp: null, followUpSay: "" }, input);
  return Object.fromEntries(Object.entries(checked).filter(([k]) => k in part && !k.startsWith("followUp")));
}

/** What stands in for an item's id when the answer comes from the CV itself. */
export const FROM_CV = "cv";
const factsOf = (i: KnownItem) => `${i.title}. ${i.body} ${i.organisation} ${i.period}`;
/** Help on a call. From memory: only facts of the person's own. Without memory: never something they "did". */
export function checkHelp(
  h: { question: string; itemId: string; points: string[]; say: string; language?: string; code?: string },
  ask: HelpAsk,
  /** False while it is still being written: nothing is put in place of what has not arrived yet. */
  whole = true,
): CallHelp {
  const question = cut(h.question, 300);
  const item = ask.items.find((i) => i.id === h.itemId);
  const heard = ask.lines.map((l) => l.text).join(" ");
  const frame = `${question} ${ask.title} ${ask.company} ${heard}`;
  const list = (max: number, ok: (p: string) => boolean) =>
    h.points
      .map((p) => cut(p, max))
      .filter((p) => p && ok(p))
      .slice(0, 4);
  const code = h.code?.trim() && { language: languageName(h.language ?? ""), text: h.code.trimEnd().slice(0, 8000) };
  const extra = code ? { code } : {};
  const facts = `${ask.items.map(factsOf).join(" ")} ${ask.cv ?? ""} ${frame}`;
  if (!item && ask.cv && h.itemId === FROM_CV) {
    const points = list(90, (p) => onlyFrom(p, facts));
    const say = keep(h.say, 700, (s) => onlyFrom(s, facts));
    // With nothing left that the CV really says, it is not from the CV.
    if (points.length || !whole)
      return { question, basis: "cv", item: null, points, say: say || (whole ? fromPoints(points) : "") };
  }
  if (!item) {
    const points = list(160, (p) => !claims(p));
    return {
      question,
      basis: ask.picture ? "screen" : "none",
      item: null,
      points,
      say: keep(h.say, 1200, (s) => !claims(s)) || (whole ? fromPoints(points) : ""),
      ...extra,
    };
  }
  const points = list(90, (p) => onlyFrom(p, facts));
  const say = keep(h.say, 700, (s) => onlyFrom(s, facts));
  if (!whole) return { question, basis: "memory", item: { id: item.id, title: item.title }, points, say };
  return {
    question,
    basis: "memory",
    item: { id: item.id, title: item.title },
    points: points.length
      ? points
      : sentences(item.body)
          .slice(0, 3)
          .map((s) => cut(s, 90)),
    say: say || cut(spoken(item.body).slice(0, 3).join(" "), 700),
  };
}

export function checkRemarks(r: Remarks, ask: RemarksAsk): Remarks {
  const source = `${ask.lines.map((l) => l.text).join(" ")} ${ask.items.map(factsOf).join(" ")} ${ask.cv ?? ""} ${ask.title} ${ask.company} ${ask.about}`;
  const points = (list: Remarks["well"]) =>
    list
      .map((p) => ({ title: cut(p.title, 120), detail: onlyFrom(p.detail, source) ? cut(p.detail, 500) : "" }))
      .filter((p) => p.title && onlyFrom(p.title, source))
      .slice(0, 3);
  return {
    headline: cut(r.headline, 160),
    well: points(r.well),
    improve: points(r.improve),
    questions: r.questions
      .map((q) => ({
        question: cut(q.question, 300),
        note: onlyFrom(q.note, source) ? cut(q.note, 300) : "",
        again: q.again,
      }))
      .filter((q) => q.question)
      .slice(0, 12),
  };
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
