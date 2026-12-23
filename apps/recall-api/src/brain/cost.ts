import type { AiTask } from "@dosinex/recall/admin";

export type Tokens = { input: number; output: number };
export type Meter = (task: AiTask, tokens: Tokens) => Promise<void>;

/** Dollars for a million tokens, which is the same number as millionths of a dollar for one. */
const PRICE: [model: string, input: number, output: number][] = [
  ["claude-sonnet-5", 2, 10],
  ["claude-opus-5-5", 4, 20],
  ["claude-opus-5-6", 4, 20],
  // Its price for long prompts; short ones cost a fifth of this.
  ["claude-haiku-5-5", 0.5, 2.5],
];
/** For a model not listed here: high on purpose, so the monthly limit is reached early and never late. */
const UNKNOWN = [10, 50] as const;

/** What one call cost, in millionths of a dollar. */
export function costMicros(model: string, t: Tokens): number {
  const found = PRICE.find(([name]) => model.startsWith(name));
  const [input, output] = found ? [found[1], found[2]] : UNKNOWN;
  return Math.ceil(t.input * input + t.output * output);
}
