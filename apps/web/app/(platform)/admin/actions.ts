"use server";

import { z } from "zod";
import { CollectionNameSchema, Slug, UserPlan } from "@/content/schemas";
import {
  deleteAccount,
  deleteLead,
  reindexPages,
  removeItem,
  resetAllowances,
  setPlan,
  setSuspended,
  signOutEverywhere,
} from "@/lib/admin";
import {
  checkPayment,
  closeAssessment,
  deleteRecruiter,
  giveRecruiterDays,
  setRecruiterSuspended,
  signOutRecruiter,
} from "@/lib/admin-hiring";
import { requireAdmin } from "@/lib/admin-session";
import { ApiError } from "@/lib/api";
import { codeProblem, guarded, INVALID, type AdminResult } from "./guard";

/*
 * What an admin can change about members and their pages. Each action first proves the caller may do it (before looking at
 * the input, so nobody else learns anything from the messages), then checks the input, then makes one recorded change.
 */

export async function setSuspendedAction(slug: unknown, suspended: unknown): Promise<AdminResult> {
  await requireAdmin("users.suspend");
  const parsed = z.object({ slug: Slug, suspended: z.boolean() }).safeParse({ slug, suspended });
  if (!parsed.success) return INVALID;
  return guarded("users.suspend", async (admin) => {
    await setSuspended(parsed.data.slug, parsed.data.suspended, admin);
    return { ok: true, message: parsed.data.suspended ? "Page suspended." : "Page restored." };
  });
}

export async function setPlanAction(slug: unknown, plan: unknown, code: unknown): Promise<AdminResult> {
  await requireAdmin("users.plan");
  const parsed = z.object({ slug: Slug, plan: UserPlan }).safeParse({ slug, plan });
  if (!parsed.success) return INVALID;
  return guarded("users.plan", async (admin) => {
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    await setPlan(parsed.data.slug, parsed.data.plan, admin);
    return { ok: true, message: `Moved to the ${parsed.data.plan === "pro" ? "Pro" : "Free"} plan.` };
  });
}

export async function signOutEverywhereAction(slug: unknown): Promise<AdminResult> {
  await requireAdmin("users.signout");
  const parsed = Slug.safeParse(slug);
  if (!parsed.success) return INVALID;
  return guarded("users.signout", async (admin) => {
    await signOutEverywhere(parsed.data, admin);
    return { ok: true, message: "Signed out everywhere." };
  });
}

export async function resetAllowancesAction(slug: unknown): Promise<AdminResult> {
  await requireAdmin("users.allowance");
  const parsed = Slug.safeParse(slug);
  if (!parsed.success) return INVALID;
  return guarded("users.allowance", async (admin) => {
    await resetAllowances(parsed.data, admin);
    return { ok: true, message: "AI allowance reset." };
  });
}

/** The page address must be typed again, and a fresh code given: a deleted account cannot be brought back. */
export async function deleteAccountAction(slug: unknown, confirmation: unknown, code: unknown): Promise<AdminResult> {
  await requireAdmin("users.delete");
  const parsed = Slug.safeParse(slug);
  if (!parsed.success || confirmation !== parsed.data) return { ok: false, error: "Type the page address to confirm." };
  return guarded("users.delete", async (admin) => {
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    const result = await deleteAccount(parsed.data, admin);
    if (result.ok) return { ok: true, message: "Account deleted." };
    return {
      ok: false,
      error:
        result.reason === "NOT_FOUND"
          ? "That account no longer exists."
          : "This person is also an admin. Turn their admin account off first.",
    };
  });
}

const Item = z.object({ slug: Slug, collection: CollectionNameSchema, id: z.string().min(1).max(64) });

export async function removeItemAction(slug: unknown, collection: unknown, id: unknown): Promise<AdminResult> {
  await requireAdmin("content.remove");
  const parsed = Item.safeParse({ slug, collection, id });
  if (!parsed.success) return INVALID;
  return guarded("content.remove", async (admin) => {
    const removed = await removeItem(parsed.data.slug, parsed.data.collection, parsed.data.id, admin);
    return removed
      ? { ok: true, message: "Removed from the page." }
      : { ok: false, error: "That item is already gone." };
  });
}

export async function deleteLeadAction(slug: unknown, id: unknown): Promise<AdminResult> {
  await requireAdmin("enquiries.delete");
  const parsed = z.object({ slug: Slug, id: z.string().uuid() }).safeParse({ slug, id });
  if (!parsed.success) return INVALID;
  return guarded("enquiries.delete", async (admin) => {
    const removed = await deleteLead(parsed.data.slug, parsed.data.id, admin);
    return removed ? { ok: true, message: "Enquiry deleted." } : { ok: false, error: "That enquiry is already gone." };
  });
}

export async function reindexPagesAction(code: unknown): Promise<AdminResult> {
  await requireAdmin("system.manage");
  return guarded("system.manage", async (admin) => {
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    const { added, total } = await reindexPages(admin);
    return {
      ok: true,
      message: added ? `Added ${added} of ${total} pages to the index.` : "The index already has every page.",
    };
  });
}

// ── Recruiters, assessments and payments ────────────────────────────────────

const RecruiterId = z.string().regex(/^[0-9a-f]{20}$/);
/** How many free days an Owner can give at once. */
const FreeDays = z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(90)]);

export async function setRecruiterSuspendedAction(id: unknown, suspended: unknown): Promise<AdminResult> {
  await requireAdmin("recruiters.suspend");
  const parsed = z.object({ id: RecruiterId, suspended: z.boolean() }).safeParse({ id, suspended });
  if (!parsed.success) return INVALID;
  return guarded("recruiters.suspend", async (admin) => {
    const changed = await setRecruiterSuspended(parsed.data.id, parsed.data.suspended, admin);
    if (!changed) return { ok: false, error: "Someone already changed this. Refresh the page." };
    return { ok: true, message: parsed.data.suspended ? "Recruiter suspended." : "Recruiter restored." };
  });
}

export async function signOutRecruiterAction(id: unknown): Promise<AdminResult> {
  await requireAdmin("users.signout");
  const parsed = RecruiterId.safeParse(id);
  if (!parsed.success) return INVALID;
  return guarded("users.signout", async (admin) => {
    await signOutRecruiter(parsed.data, admin);
    return { ok: true, message: "Signed out everywhere." };
  });
}

export async function giveRecruiterDaysAction(id: unknown, days: unknown, code: unknown): Promise<AdminResult> {
  await requireAdmin("users.plan");
  const parsed = z.object({ id: RecruiterId, days: FreeDays }).safeParse({ id, days });
  if (!parsed.success) return INVALID;
  return guarded("users.plan", async (admin) => {
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    await giveRecruiterDays(parsed.data.id, parsed.data.days, admin);
    return { ok: true, message: `Added ${parsed.data.days} free days.` };
  });
}

export async function deleteRecruiterAction(id: unknown, confirmation: unknown, code: unknown): Promise<AdminResult> {
  await requireAdmin("users.delete");
  const parsed = RecruiterId.safeParse(id);
  if (!parsed.success || confirmation !== "DELETE") return { ok: false, error: "Type DELETE to confirm." };
  return guarded("users.delete", async (admin) => {
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    const result = await deleteRecruiter(parsed.data, admin);
    if (result.ok) return { ok: true, message: "Recruiter deleted." };
    return {
      ok: false,
      error:
        result.reason === "NOT_FOUND"
          ? "That account no longer exists."
          : "This person is also an admin. Turn their admin account off first.",
    };
  });
}

export async function closeAssessmentAction(id: unknown): Promise<AdminResult> {
  await requireAdmin("assessments.close");
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return INVALID;
  return guarded("assessments.close", async (admin) => {
    const closed = await closeAssessment(parsed.data, admin);
    return closed ? { ok: true, message: "Assessment closed." } : { ok: false, error: "It is not open any more." };
  });
}

export async function checkPaymentAction(reference: unknown): Promise<AdminResult> {
  await requireAdmin("payments.check");
  const parsed = z
    .string()
    .regex(/^dsx_[0-9a-f]{32}$/)
    .safeParse(reference);
  if (!parsed.success) return INVALID;
  return guarded("payments.check", async (admin) => {
    try {
      return { ok: true, message: await checkPayment(parsed.data, admin) };
    } catch (err) {
      if (err instanceof ApiError)
        return { ok: false, error: "We couldn't reach the payment service. Try again in a minute." };
      throw err;
    }
  });
}
