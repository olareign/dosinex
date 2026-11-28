"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { EventKind } from "@/content/assessments";
import { logEvent, saveAnswer, startAttempt, submitAttempt, type EventOutcome } from "@/lib/hiring";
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
