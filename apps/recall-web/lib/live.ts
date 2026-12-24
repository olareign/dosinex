import type { Feedback, FeedbackLine, Practice, Problem } from "@dosinex/recall";
import type { Result } from "./result";

const LOST: Problem = {
  code: "AWAY",
  message: "The connection dropped. Your words are still here. Press Get feedback again.",
};

/** Splits what has arrived into whole lines, and keeps the unfinished rest for next time. */
export function wholeLines(text: string): { lines: string[]; rest: string } {
  const all = text.split("\n");
  const rest = all.pop()!;
  return { lines: all.filter(Boolean), rest };
}

/** Sends an answer. `onPart` hears each piece of feedback as soon as it is written. Sending twice records it once. */
export async function answerLive(
  questionId: string,
  input: { key: string; text: string; seconds: number; how: "spoken" | "typed" },
  onPart: (part: Partial<Feedback>) => void,
): Promise<Result<Practice>> {
  try {
    const res = await fetch(`/api/answers/${encodeURIComponent(questionId)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok || !res.body) {
      const problem = (await res.json().catch(() => null)) as Problem | null;
      return { ok: false, ...(problem?.message ? problem : LOST) };
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { ok: false, ...LOST };
      const got = wholeLines(rest + value);
      rest = got.rest;
      for (const l of got.lines) {
        const line = JSON.parse(l) as FeedbackLine;
        if ("part" in line) onPart(line.part);
        else if ("done" in line) return { ok: true, data: line.done };
        else return { ok: false, ...line.problem };
      }
    }
  } catch {
    return { ok: false, ...LOST };
  }
}
