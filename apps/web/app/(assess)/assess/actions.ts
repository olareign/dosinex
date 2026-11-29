"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { EventKind } from "@/content/assessments";
import { mediaTicket } from "@/lib/assess-api";
import {
  logEvent,
  myInvite,
  runVisibleTests,
  saveAnswer,
  startAttempt,
  submitAttempt,
  writable,
  type EventOutcome,
} from "@/lib/hiring";
import { requireAccount } from "@/lib/session";
import { hiring } from "@/lib/store";

/*
 * The professional's side of an assessment. Each action finds the invitation through the signed-in person's own page
 * address, so nobody can answer, start or read someone else's. Timing is the server's: an answer that arrives after
 * the deadline (plus a short grace) is refused, whatever the browser's clock says.
 */

export type TakeResult = { ok: true; notice?: string } | { ok: false; error: string };
const Id = z.string().uuid();
const NOT_FOUND = "That assessment was not found.";

async function slug(): Promise<string> {
  return (await requireAccount()).account.slug;
}

export async function respondAction(inviteId: unknown, accept: unknown): Promise<TakeResult> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  if (!i.success || typeof accept !== "boolean") return { ok: false, error: NOT_FOUND };
  if (!(await hiring().respond(s, i.data, accept, new Date())))
    return { ok: false, error: "You have already answered this invitation." };
  revalidatePath("/dashboard/assessments");
  revalidatePath(`/assess/${i.data}`);
  return {
    ok: true,
    notice: accept
      ? "Accepted. Start whenever you are ready, before it closes."
      : "Declined. The recruiter has been told.",
  };
}

export async function startAction(inviteId: unknown): Promise<TakeResult> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  if (!i.success) return { ok: false, error: NOT_FOUND };
  const r = await startAttempt(s, i.data);
  if (r.ok) revalidatePath(`/assess/${i.data}`);
  return r;
}

export async function saveAnswerAction(inviteId: unknown, itemId: unknown, value: unknown): Promise<TakeResult> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const it = Id.safeParse(itemId);
  if (!i.success || !it.success) return { ok: false, error: NOT_FOUND };
  return saveAnswer(s, i.data, it.data, value);
}

export async function logEventAction(inviteId: unknown, kind: unknown, detail: unknown): Promise<EventOutcome | null> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const k = EventKind.safeParse(kind);
  if (!i.success || !k.success) return null;
  return logEvent(s, i.data, k.data, typeof detail === "string" ? detail.slice(0, 200) : "");
}

export async function submitAction(inviteId: unknown): Promise<TakeResult> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  if (!i.success) return { ok: false, error: NOT_FOUND };
  const r = await submitAttempt(s, i.data);
  if (r.ok) {
    revalidatePath(`/assess/${i.data}`);
    revalidatePath("/dashboard/assessments");
  }
  return r;
}

export async function rateAction(inviteId: unknown, rating: unknown, note: unknown): Promise<TakeResult> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const r = z.number().int().min(1).max(5).safeParse(rating);
  const n = z
    .string()
    .trim()
    .max(500)
    .safeParse(note ?? "");
  if (!i.success) return { ok: false, error: NOT_FOUND };
  if (!r.success) return { ok: false, error: "Choose a rating from 1 to 5." };
  if (!(await hiring().rate(s, i.data, r.data, n.success ? n.data : ""))) return { ok: false, error: NOT_FOUND };
  return { ok: true, notice: "Thank you. Your rating was sent anonymously." };
}

export async function candidateNoteAction(inviteId: unknown, note: unknown): Promise<TakeResult> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const n = z.string().trim().min(3, "Write a short note").max(500, "Keep it under 500 characters").safeParse(note);
  if (!i.success) return { ok: false, error: NOT_FOUND };
  if (!n.success) return { ok: false, error: n.error.issues[0]!.message };
  if (!(await hiring().noteFromCandidate(s, i.data, n.data))) return { ok: false, error: NOT_FOUND };
  return { ok: true, notice: "Your note was added. The recruiter sees it beside the record." };
}

/** "Run tests" on a coding question: the visible tests only, on the API's runner. */
export async function runTestsAction(inviteId: unknown, itemId: unknown, value: unknown) {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const it = Id.safeParse(itemId);
  if (!i.success || !it.success) return { ok: false as const, error: NOT_FOUND };
  return runVisibleTests(s, i.data, it.data, value);
}

const Scope = z.union([z.literal("camera"), z.literal("screen"), z.string().regex(/^recording:[0-9a-f-]{36}$/)]);

/**
 * A five-minute ticket for this browser to send one recording or snapshot straight to the API. Given only for an
 * attempt in progress that is the person's own, and only for what the assessment asks for.
 */
export async function mediaTicketAction(
  inviteId: unknown,
  scope: unknown,
): Promise<{ ok: true; url: string; token: string } | { ok: false; error: string }> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const sc = Scope.safeParse(scope);
  if (!i.success || !sc.success) return { ok: false, error: NOT_FOUND };
  const inv = await myInvite(s, i.data);
  if (!inv || !writable(inv, new Date())) return { ok: false, error: "Time is up for this assessment." };
  if (sc.data.startsWith("recording:")) {
    const item = (await hiring().items(inv.assessmentId)).find((x) => x.id === sc.data.slice(10));
    if (item?.kind !== "recording") return { ok: false, error: NOT_FOUND };
  } else if (!inv.assessment.strict[sc.data as "camera" | "screen"]) return { ok: false, error: NOT_FOUND };
  const t = mediaTicket("media-put", inv.id, sc.data);
  if (!t) return { ok: false, error: "Recording is not available right now. Try again in a moment." };
  return { ok: true, ...t };
}

/** A playback link for the person's own recording, while they review it before submitting. */
export async function myMediaUrlAction(inviteId: unknown, mediaId: unknown): Promise<string | null> {
  const s = await slug();
  const i = Id.safeParse(inviteId);
  const m = Id.safeParse(mediaId);
  if (!i.success || !m.success) return null;
  const inv = await myInvite(s, i.data);
  const meta = inv ? await hiring().mediaMeta(m.data) : null;
  if (!meta || meta.inviteId !== i.data || meta.kind !== "recording") return null;
  const t = mediaTicket("media-get", meta.id, "");
  return t ? `${t.url}?t=${encodeURIComponent(t.token)}` : null;
}
