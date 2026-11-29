"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AnswerValue } from "@/content/assessments";
import { markPractice, practiceById } from "@/content/practice";
import { siteTag } from "@/lib/site";
import { requireAccount } from "@/lib/session";
import { hiring } from "@/lib/store";
import { revalidateTag } from "next/cache";

/* Practice tests and "Skill checked" badges, the professional's own side. Everything is scoped to their page. */

export type PracticeOutcome =
  { ok: true; score: number; max: number; rows: { id: string; right: boolean }[] } | { ok: false; error: string };

export async function submitPracticeAction(setId: unknown, raw: unknown): Promise<PracticeOutcome> {
  const { account } = await requireAccount();
  const set = typeof setId === "string" ? practiceById(setId) : undefined;
  const answers = z.record(z.string().max(80), AnswerValue).safeParse(raw);
  if (!set) return { ok: false, error: "That practice test was not found." };
  if (!answers.success) return { ok: false, error: "Your answers could not be read. Try again." };
  const out = markPractice(set, answers.data);
  await hiring().addPractice(account.slug, {
    id: randomUUID(),
    templateId: set.id,
    score: out.score,
    max: out.max,
    at: new Date().toISOString(),
  });
  revalidatePath("/dashboard/assessments");
  return { ok: true, score: out.score, max: out.max, rows: out.rows.map((r) => ({ id: r.id, right: r.right })) };
}

export async function showBadgeAction(inviteId: unknown, shown: unknown): Promise<{ ok: boolean; error?: string }> {
  const { account } = await requireAccount();
  const i = z.string().uuid().safeParse(inviteId);
  if (!i.success || typeof shown !== "boolean") return { ok: false, error: "That badge was not found." };
  if (!(await hiring().showBadge(account.slug, i.data, shown)))
    return { ok: false, error: "That badge was not found." };
  revalidatePath("/dashboard/assessments");
  revalidatePath(`/${account.slug}`);
  revalidateTag(siteTag(account.slug), { expire: 0 });
  return { ok: true };
}
