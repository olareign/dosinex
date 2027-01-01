import { z } from "zod";
import { type CodeAnswer, CodeLanguage, SAMPLE_CODE } from "./code.js";
import type { Problem, Writer } from "./contracts.js";

/* Help during a real call, and the remarks after it. */

export const CALL_KIND = { interview: "Interview", other: "Meeting or other call" } as const;
export type CallKind = keyof typeof CALL_KIND;
/** Who said a line. `room`: one microphone heard everyone, so nobody can tell. */
export const SPEAKERS = ["them", "me", "room"] as const;
export type Speaker = (typeof SPEAKERS)[number];
export const CallLine = z.object({
  who: z.enum(SPEAKERS),
  text: z.string().trim().min(1).max(2000),
  /** Seconds into the call. Missing from older pages. */
  at: z.number().int().min(0).max(86_400).optional().catch(undefined),
});
export type CallLine = z.infer<typeof CallLine>;

/**
 * The made-up call on the start screen: how long after the line before, and the line. The other side is read out; the
 * person's own answers are only written.
 */
export const SAMPLE_CALL: readonly (CallLine & { after: number })[] = [
  { after: 0, who: "them", text: "Thanks for joining. I have read your CV, so let's go straight in." },
  { after: 500, who: "them", text: "Tell me about a time something went wrong at work." },
  {
    after: 3500,
    who: "me",
    text: "One night a job ran twice and some people were paid twice. I stopped it first, so nothing else could go out, and then I found the cause.",
  },
  { after: 900, who: "them", text: "And how do you help someone new on your team?" },
  {
    after: 3500,
    who: "me",
    text: "I sat with a new teammate for half an hour every morning, because they were stuck. In six weeks they finished their first piece of work alone. I learned to ask how people like to be helped.",
  },
  { after: 900, who: "them", text: "Have you ever managed a budget for a large team?" },
  { after: 3500, who: "me", text: "Not yet. The closest I have come is planning the hours for a team of three." },
  {
    after: 900,
    who: "them",
    text: "Last one. I have put a short exercise on the screen. Take a moment, then talk me through it.",
  },
  {
    after: 12_000,
    who: "me",
    text: "I would count every letter first, then go through the text again and stop at the first one I counted once.",
  },
  { after: 900, who: "them", text: "Great, that is everything from me. Thank you for your time." },
];

/** The line of the sample call that shows an exercise, and the answer to that exercise when no AI can look at it. */
export const SAMPLE_EXERCISE = SAMPLE_CALL.findIndex((l) => l.text.includes("on the screen"));
export const SAMPLE_ANSWER = {
  question: "Find the first letter that appears only once",
  say: "- I go through the text **twice**.\n- First I **count every letter**.\n- Then I stop at **the first count of one**.\nI'd walk through the text once and count how often each letter appears. Then I'd go through it again from the start, and the first letter with a count of one is the answer. It needs two passes, because a letter that looks alone early on can still come back at the end.\n**Steps:** Count every letter in a map, then return the first one with a count of one.\n**Why:** One pass can't know what is still to come.\n**Trade-offs:** It takes a little memory for the counts, and stays quick on a long text.",
  code: {
    language: "JavaScript",
    text: SAMPLE_CODE.JavaScript,
  },
} as const;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max.toLocaleString("en")} characters`);
const Key = z.string().min(8).max(80);
export const CallInput = z.object({
  key: Key,
  kind: z.enum(["interview", "other"]),
  title: text(160).min(2, "Say what the call is about"),
  company: text(160).default(""),
  about: text(20_000).default(""),
  /** The CV they sent for this job, from the ones they uploaded. */
  cvId: z.uuid().nullable().default(null),
  allowed: z.literal(true, "Tick this once you have checked"),
  /** The made-up call on the start screen. */
  sample: z.boolean().default(false),
});
export type CallInput = z.infer<typeof CallInput>;
/** Changes to the context used for subsequent answers on an active call. */
export const LiveDetails = CallInput.pick({ title: true, company: true, about: true, cvId: true });
export type LiveDetails = z.infer<typeof LiveDetails>;

const When = z.iso.datetime({ offset: true, error: "Choose the day and time" }).transform((v, ctx) => {
  const ahead = Date.parse(v) - Date.now();
  if (ahead < -10 * 60_000) ctx.addIssue({ code: "custom", message: "That time has passed" });
  if (ahead > 366 * 86_400_000) ctx.addIssue({ code: "custom", message: "Choose a day within a year" });
  return new Date(v).toISOString();
});
/** A call written down before it happens. */
export const PlanCallInput = CallInput.omit({ allowed: true, sample: true }).extend({ at: When });
export type PlanCallInput = z.infer<typeof PlanCallInput>;
export const MoveCallInput = z.object({ at: When });
export const OpenCallInput = CallInput.pick({ allowed: true });
/** A question the person has nothing for yet, answered in their own words. */
export const GapInput = z.object({
  question: z.string().trim().min(3).max(2000),
  title: text(200).min(2, "Give it a short name"),
  body: text(4000).min(15, "Say a little more, so there is something to remind you of"),
});
export type GapInput = z.infer<typeof GapInput>;
/** Trying the help from the home page. */
export const TryInput = z.object({ question: text(300).min(3, "Type a question") });

/** What fits through every door on the way, after the browser has made the picture smaller. */
export const PICTURE_MOST = 3_000_000;
/** Earlier screenshots that go along with a follow-up: the last few, and never more than fits beside a new one. */
export const SEEN_MOST = 3;
export const SEEN_BYTES = 2_500_000;
/** A screenshot, or a photo of a screen. Read once to write the answer and never stored. */
export const Picture = z.object({
  type: z.enum(["image/jpeg", "image/png", "image/webp"], "Use a JPG, PNG or WebP picture"),
  data: z
    .base64("That picture could not be read")
    .min(100, "That picture is empty")
    .max(PICTURE_MOST, "That picture is too large"),
});
export type Picture = z.infer<typeof Picture>;
/** The speeds people pick on the desktop card. Only their names are ever shown there, never a model. */
export const SPEEDS = ["fast", "balanced", "deep"] as const;
export type Speed = (typeof SPEEDS)[number];
export const SPEED_NAME: Record<Speed, string> = { fast: "Fast", balanced: "Balanced", deep: "Deep" };
/** A field of work picked on the desktop card, from the admin's list or typed by the person. One short line. */
export const FIELD_MOST = 60;
export const Field = z
  .string()
  .transform((v) =>
    v
      .replace(/[\u0000-\u001f\u007f<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  )
  .pipe(z.string().min(2).max(FIELD_MOST));

const HelpBody = z.object({
  key: Key,
  /** The person pressed the button, so there is always an answer. Otherwise only a real question gets one. */
  asked: z.boolean().default(false),
  /** The last lines, oldest first. */
  lines: z.array(CallLine).max(100).default([]),
  /** Something on the screen that needs an answer, such as an exercise. */
  picture: Picture.optional(),
  /** The language they last switched an answer to, for when the exercise does not show one. */
  prefer: CodeLanguage.optional().catch(undefined),
  /** Screenshots already answered on this call, oldest first, so a follow-up about one can still see it. */
  seen: z
    .array(Picture)
    .max(SEEN_MOST)
    .default([])
    .refine((all) => all.reduce((n, p) => n + p.data.length, 0) <= SEEN_BYTES, "Those screenshots are too large"),
  /** The speed picked on the desktop card. Left out by the website and older apps. */
  speed: z.enum(SPEEDS).optional().catch(undefined),
  /** Their field of work, from the desktop card. Left out: the call's own job is enough. */
  field: Field.optional().catch(undefined),
});
export const HelpInput = HelpBody.refine((i) => i.picture || i.lines.length, {
  path: ["lines"],
  message: "Nothing was said yet",
});
export type HelpInput = z.infer<typeof HelpInput>;
/** Turns the code of an answer into another language, or back. */
export const RecodeInput = z.object({ moment: z.uuid(), language: CodeLanguage });
export const HELP_BASIS = {
  memory: "From your memory",
  none: "Not on your CV",
  screen: "From your screenshot",
  cv: "From your CV",
} as const;
export type HelpBasis = keyof typeof HELP_BASIS;
export type CallHelp = {
  question: string;
  basis: HelpBasis;
  /** The kept item it comes from. */
  item: { id: string; title: string } | null;
  /** A few words each, to glance at. Only answers from before December 2026 have any. */
  points: string[];
  /**
   * The answer, ready to say: bullets first, each on its own line after "- ", then the whole of it in paragraphs. The
   * words that carry it stand between two pairs of stars. `plainSay` takes both kinds of mark out. Older answers start
   * with a sentence, or are one paragraph.
   */
  say: string;
  /** With a screenshot that asks for code, and with technical answers that a piece of code makes clearer. */
  code?: CodeAnswer | null;
};
const BULLET = /^\s*[-•*]\s+/;
/** The answer without its marks, as it is said. Every bullet keeps its own line. */
export const plainSay = (say: string): string =>
  say
    .split("\n")
    .map((l) => l.replace(BULLET, ""))
    .join("\n")
    .replace(/\*\*/g, "");
/** The answer line by line. `bullet`: it belongs to the list. The stars around key words are still there. */
export const sayLines = (say: string): { text: string; bullet: boolean }[] =>
  say
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => ({ text: l.replace(BULLET, "").trim(), bullet: BULLET.test(l) }));
/** The answer in pieces, so a page can make the key words bold without ever reading it as HTML. */
export const sayParts = (say: string): { text: string; key: boolean }[] =>
  say
    .split("**")
    .map((text, i) => ({ text, key: i % 2 === 1 }))
    .filter((p) => p.text);
export type CallMoment = CallHelp & { id: string; writtenBy: Writer; createdAt: string };
/** One line of the reply while help is being written. `done: null` means it was not a question after all. */
export type HelpLine = { part: Partial<CallHelp> } | { done: CallMoment | null } | { problem: Problem };

/** About three hours of talking. Older lines are let go first. */
export const CALL_MOST_LINES = 3000;
export const EndCallInput = z.object({
  seconds: z.number().int().min(0).max(86_400),
  lines: z.array(CallLine).max(CALL_MOST_LINES),
});
export type EndCallInput = z.infer<typeof EndCallInput>;
/** What was said on a call, kept for the person alone until they delete the call. */
export type Talk = { lines: CallLine[]; swapped: boolean };
/** "Swap who said what": says which way round it should be, so pressing twice by accident changes nothing. */
export const SwapInput = z.object({ swapped: z.boolean() });
/** Sent every half minute while listening, so the time is counted even if the page is closed. */
export const BeatInput = EndCallInput.pick({ seconds: true });
/** null: nothing is being counted. */
export type BeatReply = { secondsLeft: number | null };

const Point = z.object({ title: z.string(), detail: z.string() });
export const Remarks = z.object({
  headline: z.string(),
  well: z.array(Point),
  improve: z.array(Point),
  questions: z.array(z.object({ question: z.string(), note: z.string(), again: z.boolean() })),
});
export type Remarks = z.infer<typeof Remarks>;

export type CallSummary = {
  id: string;
  kind: CallKind;
  title: string;
  company: string;
  seconds: number;
  ended: boolean;
  /** Questions that got help. */
  helped: number;
  headline: string;
  createdAt: string;
  /** Each question on the call: how far in it came, from 0 to 1, and whether the help came from their own work. */
  marks: { at: number; known: boolean }[];
  /** Set while the call is still ahead. */
  plannedFor: string | null;
};
export type LikelyQuestion = { question: string; item: { id: string; title: string } | null };
export type PlannedCall = Pick<CallSummary, "id" | "kind" | "title" | "company"> & {
  plannedFor: string;
  likely: LikelyQuestion[];
};
export type Call = CallSummary & {
  likely: LikelyQuestion[];
  about: string;
  /** The CV the answers follow. Missing from an API older than having one for each call. */
  cv?: { id: string; name: string } | null;
  sample: boolean;
  moments: CallMoment[];
  remarks: Remarks | null;
  remarksBy: Writer | null;
  /** Names the listener should expect. */
  hints: string[];
  /** Null while the call is on, and for calls from before the conversation was kept. */
  talk?: Talk | null;
};

const ASKS =
  /^(?:(?:so|and|okay|ok|right|well|now|great|good|thanks|thank you|alright|cool|perfect)[,.\s]+)*(?:what|why|how|when|where|who|which|tell (?:me|us)|walk (?:me|us)|talk (?:me|us)|describe|explain|give (?:me|us)|share|can you|could you|would you|will you|have you|do you|did you|are you|were you|is there|i(?:'d| would) (?:love|like) to (?:hear|know)|i(?:'m| am) curious)\b/i;
/**
 * What only someone asking says, wherever it comes in the sentence. The listener on a person's own device often leaves
 * out full stops and question marks: "thanks for joining us today tell me about a time".
 */
const ASKS_ANYWHERE =
  /\b(?:tell (?:me|us) (?:about|how|why|what|when|where|who|a little|a bit|more)|(?:walk|talk) (?:me|us) through|(?:what|how|why|when|where) (?:would|do|did|have|are|were|will|should|could) you|(?:what|which|how) [a-z-]+(?: [a-z-]+){0,2} (?:would|do|did|have|are|were|will|should|could|can) you|what(?:'s| is| are| was| were) your|have you (?:ever|worked|used|built|led|managed)|(?:can|could|would) you (?:please )?(?:tell|explain|describe|walk|talk|give|share|show)|(?:i'd|i would|we'd|we would) (?:love|like) to (?:hear|know))\b/i;
/** "Can you do it in Python", "change it to JavaScript". */
const IN_ANOTHER =
  /\b(?:change|switch|convert|rewrite|translate|write|do|show|give|use|solve|try)\b.{0,40}\b(?:javascript|typescript|python|java|c\+\+|c#|c sharp|golang|php|ruby|swift|kotlin|rust)(?![\w+#])/i;
const SMALL_TALK =
  /\b(?:how are you|can you hear me|are you there|hear me okay|see my screen|how(?:'s| is) it going|does that make sense|you know what i mean|shall we (?:start|begin)|are you ready)\b/i;
/** A quick look at whether something said may be a question worth help. Cheap on purpose; the AI decides properly. */
export function mayBeQuestion(said: string): boolean {
  const last = said.trim();
  if (last.split(/\s+/).length < 4 || SMALL_TALK.test(last)) return false;
  return (
    IN_ANOTHER.test(last) ||
    ASKS_ANYWHERE.test(last) ||
    /\?["”']?$/.test(last) ||
    last.split(/(?<=[.!?])\s+/).some((s) => ASKS.test(s.trim()))
  );
}

/** Whether the last thing said may be about the code on the screen. */
export const mayBeAboutCode = (lines: readonly CallLine[]): boolean => {
  const last = lines.filter((l) => l.who !== "me").at(-1)?.text ?? "";
  return (
    IN_ANOTHER.test(last) ||
    /\b(?:code|function|loop|solution|complexity|big o|faster|optimi[sz]e|edge case|bug|line \d+|algorithm|memory|recursi\w+)\b/i.test(
      last,
    )
  );
};
