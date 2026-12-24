import type { AnswerInput, CallHelp, CallMoment, Feedback, HelpInput, Practice, Problem } from "@dosinex/recall";
import type { Result } from "./result";

/* Replies that arrive one JSON line at a time, so the first words show while the rest is written. */

type Line<Part, Done> = { part: Partial<Part> } | { done: Done } | { problem: Problem };

/** Whole lines so far, and the piece of a line that is still arriving. */
export function wholeLines(text: string): { lines: string[]; rest: string } {
  const all = text.split("\n");
  const rest = all.pop()!;
  return { lines: all.filter(Boolean), rest };
}

async function follow<Part, Done>(
  path: string,
  body: unknown,
  onPart: (part: Partial<Part>) => void,
  message: string,
): Promise<Result<Done>> {
  const lost: Problem = { code: "AWAY", message };
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) {
      const problem = (await res.json().catch(() => null)) as Problem | null;
      return { ok: false, ...(problem?.message ? problem : lost) };
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { ok: false, ...lost };
      const got = wholeLines(rest + value);
      rest = got.rest;
      for (const l of got.lines) {
        const line = JSON.parse(l) as Line<Part, Done>;
        if ("part" in line) onPart(line.part);
        else if ("done" in line) return { ok: true, data: line.done };
        else return { ok: false, ...line.problem };
      }
    }
  } catch {
    return { ok: false, ...lost };
  }
}

/** Sends an answer. Pressing again after a lost connection is safe: the key makes sure one answer is counted once. */
export const answerLive = (questionId: string, input: AnswerInput, onPart: (part: Partial<Feedback>) => void) =>
  follow<Feedback, Practice>(
    `/api/answers/${encodeURIComponent(questionId)}`,
    input,
    onPart,
    "The connection dropped. Your words are still here. Press Get feedback again.",
  );

/** Help with what was just asked on a call. Null: it was not a question after all. */
export const helpLive = (callId: string, input: HelpInput, onPart: (part: Partial<CallHelp>) => void) =>
  follow<CallHelp, CallMoment | null>(
    `/api/calls/${encodeURIComponent(callId)}/help`,
    input,
    onPart,
    "The connection dropped. Press Help me now to try again.",
  );
