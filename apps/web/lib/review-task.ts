import "server-only";
import { configOf, type Item, type Mark } from "@/content/assessments";
import type { ReviewTask } from "@/components/tasks/TaskAnswer";
import { mediaTicket } from "./assess-api";
import type { FileMeta, MediaMeta, PinRecord } from "./store/hiring";

/*
 * What the review page shows for a task answer: every test with its last result, the design's pins, the recording
 * with a fifteen-minute playback link. Built on the server for someone the page already let in.
 */

export const mediaUrl = (id: string): string | null => {
  const t = mediaTicket("media-get", id, "");
  return t ? `${t.url}?t=${encodeURIComponent(t.token)}` : null;
};

type CodeRun = { n: string; p: boolean; e: string; g: string }[];

/** The newest automatic run of a coding answer, from the mark that recorded it. */
function lastRun(marks: readonly Mark[], itemId: string): { results: CodeRun | null; note: string } {
  const m = [...marks]
    .filter((x) => x.itemId === itemId && x.source === "auto")
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!m) return { results: null, note: "The tests have not run yet. Run them now." };
  try {
    const parsed: unknown = m.quote ? JSON.parse(m.quote) : null;
    return { results: Array.isArray(parsed) ? (parsed as CodeRun) : null, note: m.comment ?? "" };
  } catch {
    return { results: null, note: m.comment ?? "" };
  }
}

export function reviewTask(
  it: Item,
  ctx: {
    marks: readonly Mark[];
    pins: readonly PinRecord[];
    media: readonly MediaMeta[];
    attachments: readonly Pick<FileMeta, "id" | "name" | "mime">[];
    answerMediaId: string | null;
    names: Map<string, string>;
  },
): ReviewTask | null {
  switch (it.kind) {
    case "code": {
      const c = configOf("code", it.config);
      const run = lastRun(ctx.marks, it.id);
      return {
        kind: "code",
        tests: c.tests.map((t) => ({ name: t.name, args: t.args, expected: t.expected, hidden: t.hidden })),
        results: run.results,
        runNote: run.note,
      };
    }
    case "frontend":
      return { kind: "frontend" };
    case "design": {
      const c = configOf("design", it.config);
      const img = ctx.attachments.find((f) => f.mime.startsWith("image/"));
      return {
        kind: "design",
        ...c,
        image: img ? { id: img.id, name: img.name } : null,
        pins: ctx.pins
          .filter((p) => p.itemId === it.id)
          .map((p) => ({ x: p.x, y: p.y, note: p.note, by: ctx.names.get(p.author) ?? p.author })),
      };
    }
    case "system": {
      const c = configOf("system", it.config);
      return { kind: "system", parts: c.parts, rules: c.rules };
    }
    case "recording": {
      const c = configOf("recording", it.config);
      const m = ctx.answerMediaId ? ctx.media.find((x) => x.id === ctx.answerMediaId) : undefined;
      return {
        kind: "recording",
        media: c.media,
        url: m ? mediaUrl(m.id) : null,
        transcript: m?.transcript ?? "",
        source: m?.transcriptSource ?? "",
        seconds: m?.seconds ?? 0,
      };
    }
    default:
      return null;
  }
}
