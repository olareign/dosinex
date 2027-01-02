import type {
  CallHelp,
  CallKind,
  CallLine,
  Certainty,
  CodeLanguage,
  CodeText,
  CueCard,
  Feedback,
  ItemKind,
  Part,
  Picture,
  Remarks,
  Writer,
} from "@dosinex/recall";
import type { AnswerModel, OneSpeed } from "@dosinex/recall/admin";
import type { Meter } from "./cost.js";

/* The thinking behind Recall, behind one narrow port: Claude when there is a key, built-in rules when there is not. */

export type SortedItem = {
  kind: ItemKind;
  title: string;
  body: string;
  organisation: string;
  period: string;
  certainty: Certainty;
};
export type KnownItem = {
  id: string;
  kind: ItemKind;
  title: string;
  body: string;
  organisation: string;
  period: string;
};
export type QuestionInput = {
  jobTitle: string;
  company: string;
  jobText: string;
  focus: "mixed" | "stories" | "technical";
  count: number;
  items: KnownItem[];
  /** The words of the CV they sent for this job. */
  cv?: string;
};
export type NewQuestion = {
  text: string;
  itemId: string | null;
  approach: string[];
  say: string;
  /** For a question about a kept item: a few of the item's own words for each part, to remind them on the cue card. */
  cues?: Partial<Record<Part, string>>;
};
export type FeedbackInput = {
  jobTitle: string;
  question: string;
  answer: string;
  seconds: number;
  item: KnownItem | null;
};
/** `followUpSay`: words they could say to the follow-up, so it never arrives without an answer. */
export type FeedbackResult = Feedback & { followUp: string | null; followUpSay: string };

/** `cv`: the words of the CV they sent for this job, or nothing. */
type OnCall = { kind: CallKind; title: string; company: string; about: string; cv?: string };
export type HelpAsk = OnCall & {
  items: KnownItem[];
  lines: CallLine[];
  asked: boolean;
  /** Something on the screen to answer. */
  picture?: Picture;
  /** The language they last asked for, for when the exercise does not show one. */
  prefer?: CodeLanguage;
  /** The code they were given last on this call, so "do it in Python" or "make it faster" can be answered. */
  before?: { question: string } & CodeText;
  /** Everything answered earlier on this call, oldest first, so a follow-up builds on any of it. */
  earlier?: { question: string; say: string; code?: CodeText }[];
  /** Screenshots already answered on this call, oldest first. */
  seen?: Picture[];
  /** Who should write it. An admin chooses. */
  by?: AnswerModel;
  /** How hard it thinks, from the speed picked on the desktop card. Left out: as calls have always run. */
  thinking?: OneSpeed;
  /** Their field of work, picked or typed on the desktop card. */
  field?: string;
  /** Nobody may take over from `by`. For an admin trying it out. */
  only?: boolean;
  /** The made-up call, whose exercise is known without looking. */
  sample?: boolean;
};
export type RemarksAsk = OnCall & { lines: CallLine[]; items: KnownItem[] };

export interface Brain {
  readonly writer: Writer;
  readonly model?: string;
  /** The same brain, telling `meter` what each call used. Only a brain that costs money has this. */
  metered?(meter: Meter): Brain;
  sort(text: string, as: "history" | "cv" | "job"): Promise<SortedItem[]>;
  questions(input: QuestionInput): Promise<NewQuestion[]>;
  /** `onPart` is told each piece as soon as it is finished and checked. The result always holds everything. */
  feedback(input: FeedbackInput, onPart?: (part: Partial<Feedback>) => void): Promise<FeedbackResult>;
  cues(title: string, text: string): Promise<CueCard[]>;
  /** Help with what was just asked on a call, or null when it was not a question. */
  help(ask: HelpAsk, onPart?: (part: Partial<CallHelp>) => void): Promise<CallHelp | null>;
  /** Lets the AI read what stays the same through a call before the first question, so that one is quick too. */
  warm?(ask: Pick<HelpAsk, keyof OnCall | "items" | "by">): Promise<void>;
  /** The same solution in another language. Null when it cannot be done. */
  recode(code: { question: string } & CodeText, language: CodeLanguage, by?: AnswerModel): Promise<string | null>;
  /** What went well on a call and what to work on. */
  remarks(ask: RemarksAsk): Promise<Remarks>;
}
export const BRAIN = Symbol("BRAIN");
