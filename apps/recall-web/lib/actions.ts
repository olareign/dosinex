"use server";

import type {
  BeatReply,
  Call,
  CallHelp,
  CallInput,
  ConnectGo,
  Cue,
  DosinexCvs,
  EndCallInput,
  GapInput,
  ImportRecord,
  ImportResult,
  Item,
  KeepVideoInput,
  KeepVideoStart,
  OnlineVideo,
  OpenVideo,
  PlanCallInput,
  Practice,
  ScriptText,
  SessionStart,
  SettleState,
  ShareResult,
} from "@dosinex/recall";
import { ConnectAskId, FILE_MAX_BYTES } from "@dosinex/recall";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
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
/** Both doors end the same way: a session, or the page that says why not yet. */
async function enter(path: string, body: unknown, joins = false): Promise<Result> {
  const jar = await cookies();
  let to = "/home";
  try {
    const s = await post<SessionStart>(path, body);
    const seconds = Math.floor((Date.parse(s.expiresAt) - Date.now()) / 1000);
    jar.set(SESSION, s.token, cookieOptions(Math.max(60, seconds)));
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    const { code, ask } = err.problem;
    if (code === "ASKED") to = "/sign-in?asked=1";
    else if (code !== "NOT_OPEN") return { ok: false, ...err.problem };
    else if (!ask) to = "/sign-in?shut=1";
    else if (
      joins &&
      (await post("/v1/auth/ask", { token: ask }).then(
        () => true,
        () => false,
      ))
    )
      to = "/sign-in?asked=1";
    else {
      jar.set(ASK, ask, cookieOptions(900));
      to = "/sign-in?closed=1";
    }
  }
  redirect(to);
}
/** With a Dosinex email and password typed here. Dosinex checks it; nothing of it is kept or logged on the way. */
export async function signInHere(input: { email: string; password: string }): Promise<Result> {
  return enter("/v1/auth/sign-in", input);
}
export async function createAccount(input: {
  name: string;
  email: string;
  password: string;
  agree: boolean;
}): Promise<Result> {
  // Signing up is asking to come in, so an admin always sees a new person.
  return enter("/v1/auth/sign-up", input, true);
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
/** The words of a script file. The file is read and let go. */
export async function readScriptFile(form: FormData): Promise<Result<ScriptText>> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { ok: false, code: "CHECK_FILE", message: "Choose a file first." };
  if (file.size > FILE_MAX_BYTES)
    return { ok: false, code: "CHECK_FILE", message: "That file is bigger than 3 MB. Send a smaller one." };
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  return run(() => post("/v1/scripts/file", { name: file.name, data }), false);
}

// ── Videos kept online ──────────────────────────────────────────────────────
// The file itself goes straight from the browser to storage: only its address passes through here.

export async function startKeeping(input: KeepVideoInput): Promise<Result<KeepVideoStart>> {
  return run(() => post("/v1/videos", input), false);
}
export async function finishKeeping(videoId: string): Promise<Result<OnlineVideo>> {
  return run(() => post(`/v1/videos/${id(videoId)}/arrived`));
}
export async function openOnlineVideo(videoId: string): Promise<Result<OpenVideo>> {
  return run(() => api(`/v1/videos/${id(videoId)}/open`), false);
}
export async function deleteOnlineVideo(videoId: string): Promise<Result<void>> {
  return run(() => api(`/v1/videos/${id(videoId)}`, { method: "DELETE" }));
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

// ── Passes ──────────────────────────────────────────────────

/** Opens Paystack's page. The person comes back to /plan, on the address they are using now. */
export async function buyPass(key: string, days: number): Promise<Result<{ url: string }>> {
  const h = await headers();
  const host = h.get("host") ?? "";
  const site = `${host.startsWith("localhost") ? "http" : "https"}://${host}`;
  return run(() => post("/v1/plan/buy", { key, days, site }), false);
}
export async function settlePass(reference: string): Promise<Result<SettleState>> {
  return run(() => post("/v1/plan/settle", { reference }));
}

// ── Calls ───────────────────────────────────────────────────────────────────

export async function startCall(input: CallInput): Promise<Result<Call>> {
  return run(() => post("/v1/calls", input), false);
}
export async function planCall(input: Omit<PlanCallInput, "about"> & { about: string }): Promise<Result<Call>> {
  return run(() => post("/v1/calls/planned", input));
}
export async function moveCall(callId: string, at: string): Promise<Result<Call>> {
  return run(() => api<Call>(`/v1/calls/${id(callId)}`, { method: "PATCH", body: { at } }));
}
export async function openCall(callId: string): Promise<Result<Call>> {
  return run(() => post(`/v1/calls/${id(callId)}/open`, { allowed: true }), false);
}
export async function fillGap(input: GapInput): Promise<Result<Item>> {
  return run(() => post("/v1/calls/gaps", input));
}
export async function tryQuestion(question: string): Promise<Result<CallHelp>> {
  return run(() => post("/v1/calls/try", { question }), false);
}
/** Says how long this call has been listened to. */
export async function beatCall(callId: string, seconds: number): Promise<Result<BeatReply>> {
  return run(() => post(`/v1/calls/${id(callId)}/beat`, { seconds }), false);
}
/** Ends the call and writes the remarks. The words go along once and are not kept. */
export async function endCall(callId: string, input: EndCallInput): Promise<Result<Call>> {
  return run(() => post(`/v1/calls/${id(callId)}/end`, input));
}
export async function practiseCall(callId: string): Promise<Result<Practice>> {
  return run(() => post(`/v1/calls/${id(callId)}/practice`));
}
export async function deleteCall(callId: string): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/calls/${id(callId)}`, { method: "DELETE" }));
}
