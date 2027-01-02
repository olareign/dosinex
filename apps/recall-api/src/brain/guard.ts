import {
  type CallHelp,
  CueCard,
  DID,
  Feedback,
  ITEM_KINDS,
  languageName,
  PARTS,
  type Remarks,
  sayLines,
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
/**
 * A blank to fill in, in any shape: "[your tool]", "<company>", "(insert your tools)", "____". Nobody can read one aloud.
 * Words about code are no blank: "<input>", "Array<number>", "items[0]" and "{ name, age }" stay.
 */
const FILL = "(?:insert|input|enter|add|fill in)";
const GAP = "(?:tool|company|name|number|date|result|role|team)s?";
const BLANK = new RegExp(
  [
    String.raw`(?<![\w\])])\[[^\]]*[a-z]{2}`,
    String.raw`^[^[\]]*\]`,
    String.raw`(?<!\w)<\s*(?:${FILL} (?:your|the|an?|${GAP})\b[a-z ]*|(?:your|the|an?) [a-z ]+|${GAP}(?: [a-z ]+)?)>`,
    String.raw`\{\s*(?:${FILL}|your|the|an?|${GAP}) [a-z ]*[a-z]\s*\}`,
    String.raw`\((?:${FILL} (?:your|${GAP})\b[^)]*|your ${GAP})\)`,
    "_{3,}",
    String.raw`^\W*(?:insert|input|fill in) your\b`,
    String.raw`\b(?:insert|input|fill in) your \w+(?: \w+)? here\b`,
  ].join("|"),
  "i",
);
const cut = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);
/** A new sentence starts after a space, so "Node.js" and "99.9%" stay whole. */
const spoken = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?]\**)\s+/);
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
  const seen = new Set<string>();
  return list.flatMap((q): NewQuestion[] => {
    const text = cut(q.text, 400);
    if (!text || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    const item = q.itemId ? input.items.find((i) => i.id === q.itemId) : undefined;
    if (item) {
      // Only the item's own facts, in a few words each: what is not there falls back to the part's name on the card.
      const facts = factsOf(item);
      const cues = Object.fromEntries(
        PARTS.flatMap((p) => {
          const c = cut(q.cues?.[p] ?? "", 60).replace(/[.!?]+$/, "");
          return c && c.split(" ").length <= 6 && onlyFrom(c, facts) ? [[p, c]] : [];
        }),
      );
      return [{ text, itemId: item.id, approach: [], say: "", cues }];
    }
    const approach = q.approach
      .map((a) => cut(a, 240))
      .filter((a) => a && !claims(a))
      .slice(0, 3);
    return [
      {
        text,
        itemId: null,
        approach,
        say: keep(q.say, 1200, (s) => !claims(s) && !BLANK.test(s)) || fromPoints(approach),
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
      better: onlyFrom(f.better, source) ? keep(f.better, 900, (s) => !BLANK.test(s)) : "",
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
    followUpSay: keep(f.followUpSay, 900, (s) => !BLANK.test(s) && onlyFrom(s, `${source} ${f.followUp ?? ""}`)),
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
/** And when it comes from what the person said about themselves on this very call. */
export const FROM_SAID = "said";
const factsOf = (i: KnownItem) => `${i.title}. ${i.body} ${i.organisation} ${i.period}`;
/** An employer or client nobody mentioned: "at Contoso", "for Initech". */
const PLACES = /\b(?:at|for|joined|left)\s+([A-Z][A-Za-z0-9&]+)/g;
/**
 * Whether a sentence may be said as the person's own. No figure they never gave, no place they never worked at, and
 * nothing they "did" with a tool they never named. What everybody knows about a tool may be said.
 */
/** Words that make a figure one about the person or their results, and not about how a tool works. */
const ABOUT_THEM =
  /\b(?:I|my|me|we|our|us|team|clients?|customers?|users?|company|saved?|cut|grew|dropped|fell|rose|reduced|increased|improved)\b/i;
const CHOICE = /\bmy (?:pick|choice)\b/i;
const theirOwn = (sentence: string, facts: string, own: string) => {
  if (newFigures(sentence, facts).length && ABOUT_THEM.test(sentence)) return false;
  const low = facts.toLowerCase();
  // In a plan, "for Kubernetes" says what a tool is for, and is no employer.
  const places = [...sentence.matchAll(PLACES)].filter(
    (m) => !(/^for\b/i.test(m[0]) && (planned(sentence) || CHOICE.test(sentence))),
  );
  if (places.some((m) => !low.includes(m[1]!.toLowerCase()))) return false;
  if (!claims(sentence)) return true;
  // What the job advert or the other side names is not something the person has used. Short forms such as API are.
  return !newNames(sentence, facts).length && !newNames(sentence, own).some((n) => /[a-z]/.test(n));
};
/** Bold opens and closes inside one sentence, so a sentence that is dropped never leaves half of it behind. */
const evenly = (s: string) => ((s.match(/\*\*/g) ?? []).length % 2 ? s.replace(/\*\*/g, "") : s);
/** The card takes 2,000 letters, with the marks. */
const SAY_MOST = 1950;
/** Said aloud, "the code below" makes no sense. */
const NOT_ALOUD =
  /\bmy (?:CV|résumé|resume) (?:does|did|is|has)|\b(?:code|snippet|example|query|handler|sketch|component|test)\s+(?:is\s+)?(?:below|above|attached)\b|^(?:this|the|here(?:'s| is))\s+(?:(?:is|a|the|short|small|following)\s+)*(?:code|snippet|example|handler|sketch|component|query|test|script)?\s*shows?\b|^here(?:'s| is) (?:the|a|some) (?:\w+ )?(?:code|snippet|query|sketch)\b/i;
/** When they could start, for how many hours, and for how much: only the person knows, so it is never guessed. */
const ASKS_TERMS =
  /\b(?:hours|notice period|how soon|start date|salary|day rate|hourly rate|pay expectations?|availab(?:le|ility))\b|\bwhen (?:can|could|would|will) you (?:be able to )?(?:start|join)\b/i;
const TERMS =
  /\d[\d,.]*|\b(?:one|two|three|four|five|six|eight|ten|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b|\bfull[- ]time\b|\bpart[- ]time\b|\bnotice period\b|\bimmediately\b|\bright away\b|\b(?:a|next|this) (?:couple of |few )?(?:weeks?|months?|monday)\b/gi;
const TO_AGREE = "I'd like to agree that with you, so it works for both of us. What would suit the team best?";
/** An answer that is all "I would" is a plan, and a plan is never "from your CV". */
const planned = (say: string) => /\bI(?:['’]d| would)\b/i.test(say) && !claims(say);
/** An answer of their own that goes on to name what they never told, such as another tool. It is tagged as not on the CV. */
const beyond = (say: string, own: string) =>
  sayLines(say).some(({ text }) =>
    spoken(text.replace(/\*\*/g, "")).some((s) => /\b(?:I|my)\b/i.test(s) && newNames(s, own).length > 0),
  );
export type Written = { question: string; itemId: string; say: string; language?: string; code?: string };
/** Help on a call. From memory or the CV: only facts of the person's own. Without: never something they "did". */
export function checkHelp(
  h: Written,
  ask: HelpAsk,
  /** False while it is still being written: nothing is put in place of what has not arrived yet. */
  whole = true,
): CallHelp {
  const question = cut(h.question, 300);
  const item = ask.items.find((i) => i.id === h.itemId);
  const heard = ask.lines.map((l) => l.text).join(" ");
  const frame = `${question} ${ask.title} ${ask.company} ${ask.about} ${heard}`;
  const code = h.code?.trim() && { language: languageName(h.language ?? ""), text: h.code.trimEnd().slice(0, 8000) };
  const facts = `${ask.items.map(factsOf).join(" ")} ${ask.cv ?? ""} ${frame}`;
  // What the person themselves told: saved work, the CV, and their own words on this call.
  const mine = `${ask.items.map(factsOf).join(" ")} ${ask.cv ?? ""} ${ask.lines
    .filter((l) => l.who !== "them")
    .map((l) => l.text)
    .join(" ")}`;
  const terms = ASKS_TERMS.test(question);
  const told = mine.toLowerCase();
  const guessed = (s: string) => terms && (s.match(TERMS) ?? []).some((t) => !told.includes(t.toLowerCase()));
  const said = (ok: (s: string) => boolean) => {
    let room = SAY_MOST;
    // Line by line, so a sentence that may not be said takes only itself out, and never the shape of the answer.
    // The marks around a command are for a page, and this is read out.
    return sayLines(h.say.replaceAll("`", ""))
      .flatMap(({ text, bullet }) => {
        const good = spoken(text).filter(
          (s) =>
            s && !BLANK.test(s) && !NOT_ALOUD.test(s.replace(/\*\*/g, "")) && !guessed(s) && ok(s.replace(/\*\*/g, "")),
        );
        const line = cut(good.map(evenly).join(" "), room);
        room -= line.length;
        return line ? [bullet ? `- ${line}` : line] : [];
      })
      .join("\n");
  };
  const base = { question, points: [], ...(code && { code }) };
  const known = `${mine} ${ask.title} ${ask.company}`;
  const own = said((s) => theirOwn(s, facts, known));
  // Part of it is not theirs, so they have to know before they say it. The words stay: each was checked above.
  if (own && (item || (ask.cv && h.itemId === FROM_CV)) && beyond(own, known))
    return { ...base, basis: ask.picture ? "screen" : "none", item: null, say: own };
  if (item && !planned(own)) {
    const say = own;
    const body = whole ? cut(spoken(item.body).slice(0, 3).join(" "), 700) : "";
    return { ...base, basis: "memory", item: { id: item.id, title: item.title }, say: say || body };
  }
  if (ask.cv && h.itemId === FROM_CV && !planned(own)) {
    const say = own;
    // With nothing left that the CV really says, it is not from the CV.
    if (say || !whole) return { ...base, basis: "cv", item: null, say };
  }
  // Told by the person on this call: true, though it is not on the CV, so it may be said as theirs.
  const say = h.itemId === FROM_SAID ? own : said((s) => !claims(s));
  return { ...base, basis: ask.picture ? "screen" : "none", item: null, say: say || (whole && terms ? TO_AGREE : "") };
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
