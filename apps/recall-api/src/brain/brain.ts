import type { Certainty, CueCard, Feedback, ItemKind, Writer } from "@dosinex/recall";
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
};
export type NewQuestion = { text: string; itemId: string | null; approach: string[] };
export type FeedbackInput = {
  jobTitle: string;
  question: string;
  answer: string;
  seconds: number;
  item: KnownItem | null;
};
export type FeedbackResult = Feedback & { followUp: string | null };

export interface Brain {
  readonly writer: Writer;
  readonly model?: string;
  /** The same brain, telling `meter` what each call used. Only a brain that costs money has this. */
  metered?(meter: Meter): Brain;
  sort(text: string, as: "history" | "cv"): Promise<SortedItem[]>;
  questions(input: QuestionInput): Promise<NewQuestion[]>;
  /** `onPart` is told each piece as soon as it is finished and checked. The result always holds everything. */
  feedback(input: FeedbackInput, onPart?: (part: Partial<Feedback>) => void): Promise<FeedbackResult>;
  cues(title: string, text: string): Promise<CueCard[]>;
}
export const BRAIN = Symbol("BRAIN");
