import { type AiTask, type AnswerModel, priceOf } from "@dosinex/recall/admin";

/** `input`: read for the first time. `stored`: read and remembered. `again`: read from what was remembered. */
export type Tokens = { input: number; stored?: number; again?: number; output: number };
export type Meter = (task: AiTask, tokens: Tokens, by: AnswerModel) => Promise<void>;

/** For a model not listed: high on purpose, so the monthly limit is reached early and never late. */
const UNKNOWN = { input: 10, again: 1, output: 50 };

/** Everything that was read, whatever it cost. */
export const readTokens = (t: Tokens) => t.input + (t.stored ?? 0) + (t.again ?? 0);
/** What one call cost, in millionths of a dollar. Dollars for a million tokens is the same number for one. */
export function costMicros({ model, fast }: AnswerModel, t: Tokens): number {
  const p = priceOf(model) ?? UNKNOWN;
  // Remembering a text costs a quarter more than reading it.
  const cost = t.input * p.input + (t.stored ?? 0) * p.input * 1.25 + (t.again ?? 0) * p.again + t.output * p.output;
  return Math.ceil(cost * (fast ? 2 : 1));
}
