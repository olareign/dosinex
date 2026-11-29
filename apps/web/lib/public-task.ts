import "server-only";
import { configOf, type Item } from "@/content/assessments";
import { starterFor, visibleTests } from "@/content/code-task";
import type { PublicTask } from "@/components/tasks/public-config";
import { hiring } from "./store";

/**
 * The settings of a task question that the person taking it may see. Hidden tests are counted, never sent; the
 * recruiter's scoring guide never leaves the server.
 */
export async function publicTask(it: Item): Promise<PublicTask | null> {
  switch (it.kind) {
    case "code": {
      const c = configOf("code", it.config);
      return {
        kind: "code",
        fn: c.fn,
        langs: c.langs,
        starters: Object.fromEntries(c.langs.map((l) => [l, starterFor(c, l)])),
        tests: visibleTests(c).map((t) => ({ name: t.name, args: t.args, expected: t.expected })),
        hidden: c.tests.length - visibleTests(c).length,
        timeoutMs: c.timeoutMs,
      };
    }
    case "frontend":
      return { kind: "frontend", ...configOf("frontend", it.config) };
    case "design": {
      const c = configOf("design", it.config);
      const img =
        c.mode === "critique"
          ? (await hiring().filesForItem(it.id, null)).find((f) => f.mime.startsWith("image/"))
          : undefined;
      return { kind: "design", ...c, image: img ? { id: img.id, name: img.name } : null };
    }
    case "system": {
      const c = configOf("system", it.config);
      return { kind: "system", parts: c.parts, rules: c.rules };
    }
    case "recording":
      return { kind: "recording", ...configOf("recording", it.config) };
    default:
      return null;
  }
}

export async function publicTasks(items: Item[]): Promise<Record<string, PublicTask>> {
  const out: Record<string, PublicTask> = {};
  for (const it of items) {
    const t = await publicTask(it);
    if (t) out[it.id] = t;
  }
  return out;
}
