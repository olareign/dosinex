import { type ExtensionCue, ExtensionCues, ExtensionToken } from "@dosinex/recall/extension";

/** Every way a request can end, so the panel always has words for it. */
export type Failure =
  | { ok: false; why: "signed-out" }
  | { ok: false; why: "offline" }
  | { ok: false; why: "paused"; message: string }
  | { ok: false; why: "away"; message: string };
type Answer<T> = { ok: true; data: T } | Failure;

const AWAY = "Recall did not answer. Try again in a minute.";
const problem = (body: unknown): { code: string; message: string } => {
  const b = body as { code?: unknown; message?: unknown } | null;
  return typeof b?.code === "string" && typeof b.message === "string"
    ? { code: b.code, message: b.message }
    : { code: "", message: AWAY };
};

async function call<T>(path: string, init: RequestInit, read: (body: unknown) => T): Promise<Answer<T>> {
  let res: Response;
  let body: unknown;
  try {
    res = await fetch(`${__RECALL_URL__}/api/extension/${path}`, {
      ...init,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      // The server may need a moment to wake up.
      signal: AbortSignal.timeout(75_000),
    });
    body = res.status === 204 ? null : await res.json().catch(() => null);
  } catch {
    return navigator.onLine ? { ok: false, why: "away", message: AWAY } : { ok: false, why: "offline" };
  }
  if (!res.ok) {
    const { code, message } = problem(body);
    if (res.status === 401) return { ok: false, why: "signed-out" };
    if (code === "PAUSED") return { ok: false, why: "paused", message };
    return { ok: false, why: "away", message };
  }
  try {
    return { ok: true, data: read(body) };
  } catch {
    return { ok: false, why: "away", message: AWAY };
  }
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export const readCues = (token: string): Promise<Answer<ExtensionCues>> =>
  call("cues", { headers: auth(token) }, (b) => ExtensionCues.parse(b));
export const redeem = (code: string, verifier: string): Promise<Answer<ExtensionToken>> =>
  call(
    "token",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, verifier }) },
    (b) => ExtensionToken.parse(b),
  );
export const endToken = (token: string): Promise<Answer<null>> =>
  call("token", { method: "DELETE", headers: auth(token) }, () => null);

/** Finds stories by any word in them, on this computer, so nothing typed here is sent. */
export function findCues(cues: ExtensionCue[], search: string): ExtensionCue[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return cues;
  return cues.filter((c) => {
    const text = [c.title, c.question, c.story, ...c.cards.flatMap((k) => [k.label, k.words, ...k.details])]
      .join(" ")
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
