"use server";

import type {
  ConnectGo,
  Cue,
  DosinexCvs,
  ImportRecord,
  ImportResult,
  Item,
  Practice,
  SessionStart,
  ShareResult,
} from "@dosinex/recall";
import { ConnectAskId, FILE_MAX_BYTES } from "@dosinex/recall";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError, ASK, BACK, CONNECT, cookieOptions, SESSION, STATE } from "./api";
import { env } from "./env";
import { backToConnect } from "./extension";
import type { Result } from "./result";

/* Each action calls one API endpoint, which checks who is asking and everything they sent. */

async function run<T>(job: () => Promise<T>, refresh = true): Promise<Result<T>> {
  try {
    const data = await job();
    if (refresh) revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) redirect("/sign-in?ended=1");
      return { ok: false, ...err.problem };
    }
    throw err;
  }
}
const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: "POST", body });
const id = (v: string) => encodeURIComponent(v);

// ── Signing in and out ──────────────────────────────────────────────────────

/** Sends the person to Dosinex to prove who they are. The random state comes back with them and must match. */
export async function continueWithDosinex(back?: unknown): Promise<void> {
  await toDosinex({ back: backToConnect(back) ?? undefined });
}
/** The same, then back to the AI app that is waiting for an answer. */
export async function signInToConnect(ask: string): Promise<void> {
  await toDosinex({ connect: ConnectAskId.safeParse(ask).data });
}
/** Each sign-in remembers one place to return to, and forgets any left over from an earlier one. */
async function toDosinex({ back, connect }: { back?: string; connect?: string }): Promise<never> {
  const state = Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString("base64url");
  const jar = await cookies();
  jar.set(STATE, state, cookieOptions(600));
  if (back) jar.set(BACK, back, cookieOptions(600));
  else jar.delete(BACK);
  if (connect) jar.set(CONNECT, connect, cookieOptions(600));
  else jar.delete(CONNECT);
  redirect(new URL(`/api/recall/open?state=${state}`, env().DOSINEX_URL).toString());
}
/** Puts the person Dosinex just vouched for on the waiting list. */
export async function askForAccess(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(ASK)?.value;
  let to = "/sign-in?asked=1";
  try {
    await post("/v1/auth/ask", { token });
    jar.delete(ASK);
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    to = err.status === 401 ? "/sign-in?again=1" : "/sign-in?away=1";
  }
  redirect(to);
}
export async function openDemo(): Promise<Result> {
  const r = await run(() => post<SessionStart>("/v1/auth/demo"), false);
  if (!r.ok) return r;
  (await cookies()).set(SESSION, r.data.token, cookieOptions(24 * 3600));
  redirect("/home");
}
export async function resetDemo(): Promise<Result> {
  const r = await run(() => post("/v1/demo/reset"));
  return r.ok ? { ok: true, data: undefined } : r;
}
export async function signOut(): Promise<void> {
  // The cookie goes even if the API is away; the session itself then ends by itself.
  await api("/v1/auth/session", { method: "DELETE" }).catch(() => undefined);
  (await cookies()).delete(SESSION);
  redirect("/");
}
export async function deleteAccount(): Promise<Result> {
  const r = await run(() => api<undefined>("/v1/me", { method: "DELETE" }), false);
  if (!r.ok) return r;
  (await cookies()).delete(SESSION);
  redirect("/sign-in?deleted=1");
}

// ── The browser extension ───────────────────────────────────────────────────

export async function approveExtension(input: unknown): Promise<Result<{ goTo: string }>> {
  return run(() => post("/v1/extension/links", input), false);
}
export async function endExtension(linkId: string): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/extension/links/${id(linkId)}`, { method: "DELETE" }));
}

// ── Memory ──────────────────────────────────────────────────────────────────

export async function pasteHistory(input: { text: string; source: string }): Promise<Result<ImportResult>> {
  return run(() => post("/v1/memory/imports/paste", input));
}
export async function sendFile(form: FormData): Promise<Result<ImportResult>> {
  const file = form.get("file");
  const bad = (message: string): Result<ImportResult> => ({
    ok: false,
    code: "CHECK_FILE",
    message,
    fields: { file: message },
  });
  if (!(file instanceof File) || file.size === 0) return bad("Choose a file first.");
  if (file.size > FILE_MAX_BYTES) return bad("That file is bigger than 3 MB. Send a smaller one.");
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  return run(() =>
    post("/v1/memory/imports/file", { name: file.name, data, as: form.get("as") === "cv" ? "cv" : "history" }),
  );
}
export async function retryImport(importId: string): Promise<Result<ImportRecord>> {
  return run(() => post(`/v1/memory/imports/${id(importId)}/retry`));
}
export async function setItemState(itemId: string, state: "kept" | "removed" | "waiting"): Promise<Result<Item>> {
  return run(() => post(`/v1/memory/items/${id(itemId)}/state`, { state }));
}
export async function keepItems(ids: string[]): Promise<Result<{ kept: number }>> {
  return run(() => post("/v1/memory/items/keep", { ids }));
}
export async function saveItem(itemId: string | null, input: unknown): Promise<Result<Item>> {
  return run(() =>
    itemId
      ? api<Item>(`/v1/memory/items/${id(itemId)}`, { method: "PATCH", body: input })
      : post<Item>("/v1/memory/items", input),
  );
}
export async function forgetEverything(): Promise<Result<undefined>> {
  return run(() => api<undefined>("/v1/memory", { method: "DELETE" }));
}

// ── CVs from Dosinex ────────────────────────────────────────────────────────

export async function listDosinexCvs(): Promise<Result<DosinexCvs>> {
  return run(() => api<DosinexCvs>("/v1/dosinex/cvs"), false);
}
export async function shareCvs(ids: string[]): Promise<Result<ShareResult>> {
  return run(() => post("/v1/dosinex/shares", { ids }));
}
export async function readPage(address: string, aboutMe: boolean): Promise<Result<ShareResult>> {
  return run(() => post("/v1/dosinex/page", { address, aboutMe }));
}
export async function refreshShare(shareId: string): Promise<Result<ShareResult>> {
  return run(() => post(`/v1/dosinex/shares/${id(shareId)}/refresh`));
}
export async function stopShare(shareId: string, forget: boolean): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/dosinex/shares/${id(shareId)}?forget=${forget}`, { method: "DELETE" }));
}

// ── AI apps ─────────────────────────────────────────────────────────────────

/** Says yes or no to an AI app. The person's own browser then carries the answer back. */
export async function answerConnect(ask: string, allow: boolean): Promise<Result<ConnectGo>> {
  return run(() => post(`/v1/connect/${id(ask)}`, { allow }), false);
}
export async function removeConnection(connectionId: string): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/connections/${id(connectionId)}`, { method: "DELETE" }));
}

// ── Practice and cues ───────────────────────────────────────────────────────

export async function startPractice(input: unknown): Promise<Result<Practice>> {
  return run(() => post("/v1/practices", input));
}
export async function sendAnswer(
  questionId: string,
  input: { key: string; text: string; seconds: number; how: "spoken" | "typed" },
): Promise<Result<Practice>> {
  return run(() => post(`/v1/questions/${id(questionId)}/answers`, input), false);
}
export async function saveAnswer(answerId: string): Promise<Result<Practice>> {
  return run(() => post(`/v1/answers/${id(answerId)}/save`), false);
}
export async function finishPractice(practiceId: string): Promise<Result<Practice>> {
  return run(() => post(`/v1/practices/${id(practiceId)}/finish`));
}
export async function makeCues(itemId: string): Promise<Result<Cue>> {
  return run(() => post("/v1/cues", { itemId }));
}
export async function editCue(cueId: string, input: unknown): Promise<Result<Cue>> {
  return run(() => api<Cue>(`/v1/cues/${id(cueId)}`, { method: "PATCH", body: input }));
}
export async function deleteCue(cueId: string): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/cues/${id(cueId)}`, { method: "DELETE" }));
}
