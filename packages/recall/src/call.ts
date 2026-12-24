import { z } from "zod";
import type { Problem, Writer } from "./contracts.js";

/* Help during a real call, and the remarks after it. */

export const CALL_KIND = { interview: "Interview", other: "Meeting or other call" } as const;
export type CallKind = keyof typeof CALL_KIND;
/** Who said a line. `room`: one microphone heard everyone, so nobody can tell. */
export const SPEAKERS = ["them", "me", "room"] as const;
export type Speaker = (typeof SPEAKERS)[number];
export const CallLine = z.object({ who: z.enum(SPEAKERS), text: z.string().trim().min(1).max(2000) });
export type CallLine = z.infer<typeof CallLine>;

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
  allowed: z.literal(true, "Tick this once you have checked"),
  /** The made-up call on the start screen. */
  sample: z.boolean().default(false),
});
export type CallInput = z.infer<typeof CallInput>;

export const HelpInput = z.object({
  key: Key,
  /** The person pressed the button, so there is always an answer. Otherwise only a real question gets one. */
  asked: z.boolean().default(false),
  /** The last few lines, oldest first. */
  lines: z.array(CallLine).min(1, "Nothing was said yet").max(12),
});
export type HelpInput = z.infer<typeof HelpInput>;
export type CallHelp = {
  question: string;
  basis: "memory" | "none";
  /** The kept item it comes from. */
  item: { id: string; title: string } | null;
  /** A few words each, to glance at. */
  points: string[];
  /** One way to say it. Empty when it could not be said from the person's own facts. */
  say: string;
};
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
};
export type Call = CallSummary & {
  about: string;
  sample: boolean;
  moments: CallMoment[];
  remarks: Remarks | null;
  remarksBy: Writer | null;
  /** Names the listener should expect. */
  hints: string[];
};

const ASKS =
  /^(?:(?:so|and|okay|ok|right|well|now|great|good|thanks|thank you|alright|cool|perfect)[,.\s]+)*(?:what|why|how|when|where|who|which|tell (?:me|us)|walk (?:me|us)|talk (?:me|us)|describe|explain|give (?:me|us)|share|can you|could you|would you|will you|have you|do you|did you|are you|were you|is there|i(?:'d| would) (?:love|like) to (?:hear|know)|i(?:'m| am) curious)\b/i;
const SMALL_TALK =
  /\b(?:how are you|can you hear me|are you there|hear me okay|see my screen|how(?:'s| is) it going|does that make sense|you know what i mean|shall we (?:start|begin)|are you ready)\b/i;
/** A quick look at whether something said may be a question worth help. Cheap on purpose; the AI decides properly. */
export function mayBeQuestion(said: string): boolean {
  const last = said.trim();
  if (last.split(/\s+/).length < 4 || SMALL_TALK.test(last)) return false;
  return /\?["”']?$/.test(last) || last.split(/(?<=[.!?])\s+/).some((s) => ASKS.test(s.trim()));
}
