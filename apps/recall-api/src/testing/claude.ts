import { vi } from "vitest";
import type { ClaudeClient } from "../brain/claude-brain.js";

export type Sent = {
  model: string;
  speed?: string;
  max_tokens: number;
  system: { text: string; cache_control?: object }[];
  messages: { content: string | { type: string; text?: string }[] }[];
};
/** Stands in for Claude on a call: writes each text one letter at a time, then the last one again and again. */
export function writes(...texts: (string | Error | { stop: string })[]) {
  const usage = { input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 5 };
  const stream = vi.fn((_: Sent) => {
    const next = texts.length > 1 ? texts.shift()! : texts[0]!;
    const text = typeof next === "string" ? next : "";
    let told: (t: string, soFar: string) => void = () => undefined;
    const s = {
      on(_e: string, f: typeof told) {
        told = f;
        return s;
      },
      finalMessage: async () => {
        if (next instanceof Error) throw next;
        for (let i = 1; i <= text.length; i++) told("", text.slice(0, i));
        const stop_reason = typeof next === "string" ? "end_turn" : next.stop;
        return { stop_reason, content: [{ type: "text", text }], usage };
      },
    };
    return s;
  });
  const create = vi.fn(async (_: Sent) => ({ stop_reason: "max_tokens", content: [], usage }));
  return { stream, create, client: { messages: { stream, create } } as unknown as ClaudeClient };
}
/** What was sent in the turn of the person, as one text. */
export const turn = (sent: Sent): string => {
  const { content } = sent.messages[0]!;
  return typeof content === "string" ? content : content.map((c) => c.text ?? "").join("");
};
