"use server";

import type {
  BeatReply,
  Call,
  CallHelp,
  CallInput,
  CvSaved,
  CallMoment,
  CodeLanguage,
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
  SharedHours,
  VideoAllowance,
  ShareLink,
  ShareResult,
} from "@dosinex/recall";
import { ConnectAskId, FILE_MAX_BYTES, NewPassword, SHARE_TOKEN } from "@dosinex/recall";
import { type DesktopApproved, DesktopAskId } from "@dosinex/recall/desktop";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError, cookieOptions, SESSION } from "./api";
import { env } from "./env";
import { inDesktopApp } from "./in-app";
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

/** Where to go after the door: back to an AI app that was asking, or Home. Never an address someone made up. */
type After = { ask?: string; join?: string; desktop?: string };
function placeAfter({ ask, desktop }: After = {}): string {
  const id = ConnectAskId.safeParse(ask).data;
  if (id) return `/connect?ask=${id}`;
  // Back to the page that hands the desktop app its code.
  const app = DesktopAskId.safeParse(desktop).data;
  return app ? `/desktop?ask=${app}` : "/home";
}
/** They pressed Accept before signing in. If it does not work now, the link's own page says why. */
async function takeHours(token: string): Promise<string> {
  if (!SHARE_TOKEN.test(token)) return "/home";
  try {
    await post("/v1/hours/accept", { token });
    return "/plan?joined=1";
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    return `/join/${token}?no=${encodeURIComponent(err.problem.code)}`;
  }
}
/** Both doors end the same way: a session, or the page that says why not. */
async function enter(path: string, body: unknown, after?: After): Promise<Result> {
  const jar = await cookies();
  let to = placeAfter(after);
  try {
    const s = await post<SessionStart>(path, body);
    const seconds = Math.floor((Date.parse(s.expiresAt) - Date.now()) / 1000);
    jar.set(SESSION, s.token, cookieOptions(Math.max(60, seconds)));
    if (after?.join) to = await takeHours(after.join);
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    if (err.problem.code !== "NOT_OPEN") return { ok: false, ...err.problem };
    to = "/sign-in?shut=1";
  }
  redirect(to);
}
/** With a Dosinex email and password typed here. Dosinex checks it; nothing of it is kept or logged on the way. */
export async function signInHere(input: { email: string; password: string }, after?: After): Promise<Result> {
  return enter("/v1/auth/sign-in", input, after);
}
export async function createAccount(
  input: { name: string; email: string; password: string; agree: boolean; code?: string },
  after?: After,
): Promise<Result> {
  return enter("/v1/auth/sign-up", input, after);
}
const DOSINEX_AWAY = {
  ok: false,
  code: "DOSINEX_AWAY",
  message: "That did not go through just now. Try again in a minute.",
} as const;
/** Dosinex keeps the passwords and sends the email. The person never leaves Recall for it. */
const askDosinex = (path: string, init: RequestInit) =>
  fetch(new URL(path, env().DOSINEX_URL), {
    method: "POST",
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
/** The answer is the same whether or not that email has an account. */
export async function forgotPassword(input: { email: string }): Promise<Result> {
  const r = await run(() => post<{ note: string }>("/v1/auth/forgot", input), false);
  if (!r.ok) return r;
  const res = await askDosinex("/api/recall/forgot", { headers: { Authorization: `Bearer ${r.data.note}` } });
  if (res?.ok) return { ok: true, data: undefined };
  console.error("[auth] the password email was not asked for:", res?.status ?? "no answer");
  return DOSINEX_AWAY;
}
export async function chooseNewPassword(token: string, input: { password: string }): Promise<Result> {
  const checked = NewPassword.safeParse(input);
  if (!checked.success) return { ok: false, code: "CHECK", message: checked.error.issues[0]!.message };
  const res = await askDosinex("/api/recall/new-password", {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: String(token), password: checked.data.password }),
  });
  if (res?.status === 410 || res?.status === 400)
    return { ok: false, code: "OLD_LINK", message: "This link was already used or is too old. Ask for a new one." };
  if (res?.ok) redirect("/sign-in?changed=1");
  console.error("[auth] the new password was not saved:", res?.status ?? "no answer");
  return DOSINEX_AWAY;
}
/** The person pressed Open Recall: a one-use code for the desktop app that asked. */
export async function approveDesktop(ask: string): Promise<Result<DesktopApproved>> {
  const id = DesktopAskId.safeParse(ask).data;
  if (!id)
    return {
      ok: false,
      code: "OLD_CODE",
      message: "This sign-in link is not right. Press Sign in with your browser in the app again.",
    };
  return run(() => post<DesktopApproved>(`/v1/auth/desktop/asks/${id}/approve`, {}), false);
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
  redirect(inDesktopApp(await headers()) ? "/sign-in" : "/");
}
export async function deleteAccount(): Promise<Result> {
  const r = await run(() => api<undefined>("/v1/me", { method: "DELETE" }), false);
  if (!r.ok) return r;
  (await cookies()).delete(SESSION);
  redirect("/sign-in?deleted=1");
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
/** The chosen file, ready to send on, or what is wrong with it. */
async function fileIn(form: FormData): Promise<{ name: string; data: string } | string> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return "Choose a file first.";
  if (file.size > FILE_MAX_BYTES) return "That file is bigger than 3 MB. Send a smaller one.";
  return { name: file.name, data: Buffer.from(await file.arrayBuffer()).toString("base64") };
}
const badFile = <T>(message: string): Result<T> => ({
  ok: false,
  code: "CHECK_FILE",
  message,
  fields: { file: message },
});
export async function sendFile(form: FormData): Promise<Result<ImportResult>> {
  const file = await fileIn(form);
  if (typeof file === "string") return badFile(file);
  return run(() => post("/v1/memory/imports/file", { ...file, as: "history" }));
}
/** A CV is kept in the list of CVs. `learn`: it is also sorted into memory, to be checked there. */
export async function sendCv(form: FormData, learn: boolean): Promise<Result<CvSaved>> {
  const file = await fileIn(form);
  if (typeof file === "string") return badFile(file);
  const replaces = form.get("replaces") ?? undefined;
  // Every page is read afresh afterwards, or the list of CVs would be missing it for as long as an old copy is kept.
  return run(() => post("/v1/cvs", { ...file, learn, replaces }));
}
export async function workspaceCvText(cvId: string): Promise<Result<{ text: string }>> {
  return run(() => api<{ text: string }>("/v1/cvs/" + id(cvId) + "/text"), false);
}
export async function liveDetails(
  callId: string,
  details: import("@dosinex/recall").LiveDetails,
): Promise<Result<Call>> {
  return run(() => api<Call>("/v1/calls/" + id(callId) + "/details", { method: "PATCH", body: details }), false);
}
export async function liveWorkspace(callId: string) {
  return run(async () => {
    const [call, me, calls] = await Promise.all([
      api<Call>("/v1/calls/" + id(callId)),
      api<import("@dosinex/recall").Me>("/v1/me"),
      api<import("@dosinex/recall").Page<import("@dosinex/recall").CallSummary>>("/v1/calls"),
    ]);
    const cvs = me.features.callCvs ? await api<import("@dosinex/recall").SavedCv[]>("/v1/cvs") : [];
    return { call, cvs, fields: me.fields ?? [], past: calls.items.filter((c) => c.ended && !c.plannedFor) };
  }, false);
}
export async function workspaceCall(callId: string): Promise<Result<Call>> {
  return run(() => api<Call>("/v1/calls/" + id(callId)), false);
}
export async function deleteCv(cvId: string): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/cvs/${id(cvId)}`, { method: "DELETE" }));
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
/** The code of an answer in another language, or back in one it was already written in. */
export async function recode(callId: string, moment: string, language: CodeLanguage): Promise<Result<CallMoment>> {
  return run(() => post(`/v1/calls/${id(callId)}/code`, { moment, language }), false);
}
/** Says how long this call has been listened to. */
export async function beatCall(callId: string, seconds: number): Promise<Result<BeatReply>> {
  return run(() => post(`/v1/calls/${id(callId)}/beat`, { seconds }), false);
}
/** Ends the call, writes the remarks and keeps the conversation. */
export async function endCall(callId: string, input: EndCallInput): Promise<Result<Call>> {
  return run(() => post(`/v1/calls/${id(callId)}/end`, input));
}
/** Puts each side of a kept conversation where it belongs. */
export async function swapTalk(callId: string, swapped: boolean): Promise<Result<Call>> {
  return run(() => api<Call>(`/v1/calls/${id(callId)}/talk`, { method: "PATCH", body: { swapped } }));
}
export async function practiseCall(callId: string): Promise<Result<Practice>> {
  return run(() => post(`/v1/calls/${id(callId)}/practice`));
}
export async function deleteCall(callId: string): Promise<Result<undefined>> {
  return run(() => api<undefined>(`/v1/calls/${id(callId)}`, { method: "DELETE" }));
}

/** Counted once for each video, whichever device it is on. */
export async function countDownload(key: string): Promise<Result<VideoAllowance>> {
  return run(() => post<VideoAllowance>("/v1/videos/downloads", { key }));
}

// ── Sharing the hours of a pass ─────────────────────────────────────────────

export async function shareHours(input: { key: string; name: string; hours: number }): Promise<Result<ShareLink>> {
  return run(() => post<ShareLink>("/v1/hours", input));
}
export async function shareLink(share: string): Promise<Result<ShareLink>> {
  return run(() => post<ShareLink>(`/v1/hours/${id(share)}/link`));
}
export async function emailShare(share: string, email: string): Promise<Result<{ sent: true }>> {
  return run(() => post<{ sent: true }>(`/v1/hours/${id(share)}/email`, { email }), false);
}
export async function changeHours(share: string, hours: number): Promise<Result<SharedHours>> {
  return run(() => post<SharedHours>(`/v1/hours/${id(share)}/change`, { hours }));
}
export async function stopSharing(share: string): Promise<Result<SharedHours>> {
  return run(() => post<SharedHours>(`/v1/hours/${id(share)}/stop`));
}
export async function joinHours(token: string): Promise<Result> {
  const r = await run(() => post("/v1/hours/accept", { token }));
  if (r.ok) redirect("/plan?joined=1");
  return r;
}
