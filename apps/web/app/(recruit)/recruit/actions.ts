"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { BuyState } from "@/components/billing/BuyPlans";
import { filtersFromParams, filtersToParams } from "@/content/discovery";
import { Slug } from "@/content/schemas";
import { recordActivity } from "@/lib/activity";
import { signOut } from "@/lib/auth";
import { startCheckout } from "@/lib/billing";
import { discoverableCandidate } from "@/lib/discovery";
import { markContacted, undoContacted } from "@/lib/hiring";
import { submitEnquiry } from "@/lib/enquiry";
import { takeRecruiterRun } from "@/lib/ratelimit";
import { getRecruitContext } from "@/lib/recruit-context";
import { getPublished } from "@/lib/site";
import { draftOutreach, interpretSearch, summariseCandidate, type Summary } from "@/lib/sourcing";
import { recruiters } from "@/lib/store";

/*
 * Everything a recruiter can do. Each action re-checks the session and the trial or paid month itself: Server Actions
 * are public endpoints, and a page that hid a button proves nothing. A candidate is only reachable if they opted in
 * to being found, and a demo recruiter only reaches demo candidates.
 */

type Result<T = undefined> = { ok: true; value?: T; notice?: string } | { ok: false; error: string };

const EXPIRED = "Your free trial has ended. Choose a plan to keep searching.";
const GONE = "This professional is no longer available in search.";

async function activeRecruiter() {
  const ctx = await getRecruitContext();
  return ctx.access.active ? ctx : null;
}

const Note = z.string().trim().max(500, "Keep the note under 500 characters");

export async function saveCandidate(slug: unknown, note: unknown = ""): Promise<Result> {
  const ctx = await activeRecruiter();
  if (!ctx) return { ok: false, error: EXPIRED };
  const s = Slug.safeParse(slug);
  const n = Note.safeParse(note ?? "");
  if (!s.success) return { ok: false, error: GONE };
  if (!n.success) return { ok: false, error: n.error.issues[0]!.message };
  if (!(await discoverableCandidate(s.data, ctx.recruiter.isDemo))) return { ok: false, error: GONE };
  const saved = await recruiters().save(ctx.email, s.data, n.data, new Date());
  if (saved === "full") return { ok: false, error: "Your shortlist is full. Remove someone to add another." };
  if (!saved) return { ok: false, error: GONE };
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: "Saved to your shortlist." };
}

export async function removeCandidate(slug: unknown): Promise<Result> {
  // Removing works even after the trial: a recruiter can always tidy their own list.
  const { email } = await getRecruitContext();
  const s = Slug.safeParse(slug);
  if (!s.success || !(await recruiters().unsave(email, s.data)))
    return { ok: false, error: "That person is not on your shortlist." };
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: "Removed from your shortlist." };
}

export async function summariseAction(
  slug: unknown,
  search: unknown,
): Promise<Result<{ summary: Summary; by: "ai" | "plain" }>> {
  const ctx = await activeRecruiter();
  if (!ctx) return { ok: false, error: EXPIRED };
  const s = Slug.safeParse(slug);
  const candidate = s.success ? await discoverableCandidate(s.data, ctx.recruiter.isDemo) : null;
  if (!candidate) return { ok: false, error: GONE };
  const params = typeof search === "string" ? Object.fromEntries(new URLSearchParams(search.slice(0, 2000))) : {};
  return { ok: true, value: await summariseCandidate(ctx.email, candidate, filtersFromParams(params)) };
}

export async function draftMessageAction(
  slug: unknown,
  opportunity: unknown,
): Promise<Result<{ message: string; by: "ai" | "plain" }>> {
  const ctx = await activeRecruiter();
  if (!ctx) return { ok: false, error: EXPIRED };
  const s = Slug.safeParse(slug);
  const candidate = s.success ? await discoverableCandidate(s.data, ctx.recruiter.isDemo) : null;
  if (!candidate) return { ok: false, error: GONE };
  const opp = typeof opportunity === "string" ? opportunity : "";
  return { ok: true, value: await draftOutreach(ctx.recruiter, candidate, opp) };
}

export type MessageState = { error?: string; sent?: boolean; message?: string; moved?: string[] };

/**
 * Sends the (recruiter-approved) message. It lands in the professional's Leads, and they get the usual enquiry email
 * with the recruiter's address to reply to, so they choose whether to answer. Demo messages are stored, never emailed.
 */
export async function sendMessageAction(_prev: MessageState, formData: FormData): Promise<MessageState> {
  const message = String(formData.get("message") ?? "");
  const ctx = await activeRecruiter();
  if (!ctx) return { error: EXPIRED, message };
  const s = Slug.safeParse(formData.get("slug"));
  if (!s.success || !(await discoverableCandidate(s.data, ctx.recruiter.isDemo))) return { error: GONE, message };
  const { recruiter } = ctx;
  const result = await submitEnquiry(
    s.data,
    { name: recruiter.name, email: recruiter.email, company: recruiter.company, message: message.trim() },
    {
      getSite: getPublished,
      allow: () => takeRecruiterRun("message", recruiter.email),
      ...(recruiter.isDemo ? { send: async () => {} } : {}),
    },
  );
  if (!result.ok) {
    if (result.reason === "INVALID") return { error: result.fieldErrors.message ?? "Check your message.", message };
    if (result.reason === "RATE_LIMITED")
      return { error: "You've sent today's limit of messages. Try again tomorrow.", message };
    return { error: GONE, message };
  }
  await recordActivity({ type: "recruiter", email: recruiter.email, slug: s.data, detail: "Messaged a professional" });
  // Saved becomes Contacted in the recruiter's own roles; the screen offers Undo for exactly these.
  const moved = await markContacted(recruiter, s.data);
  if (moved.length) revalidatePath("/recruit", "layout");
  return { sent: true, moved };
}

/** Undo for "moved to Contacted" after a message: only those who are still in Contacted go back to Saved. */
export async function undoContactedAction(slug: unknown, roleIds: unknown): Promise<Result> {
  const ctx = await getRecruitContext();
  const s = Slug.safeParse(slug);
  const ids = z.array(z.string().uuid()).max(50).safeParse(roleIds);
  if (!s.success || !ids.success) return { ok: false, error: "Nothing to undo." };
  await undoContacted(ctx.recruiter, s.data, ids.data);
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: "Moved back to Saved." };
}

export async function buyRecruiterPlan(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const { email, recruiter } = await getRecruitContext();
  const result = await startCheckout({
    email,
    audience: "recruiter",
    product: formData.get("product"),
    isDemo: recruiter.isDemo,
    returnPath: "/recruit/billing",
  });
  if (!result.ok) return { error: result.message };
  redirect(result.url);
}

export async function recruiterSignOut(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}

export type AskState = { error?: string; text?: string };

/**
 * "Describe who you need": the sentence becomes filters (AI when on, plain keywords otherwise) and the search page
 * opens with them in the address bar, so reloading or sharing the search never runs the AI again.
 */
export async function askAction(_prev: AskState, formData: FormData): Promise<AskState> {
  const text = String(formData.get("q") ?? "").slice(0, 600);
  const ctx = await activeRecruiter();
  if (!ctx) return { error: EXPIRED, text };
  if (!text.trim())
    return { error: "Describe who you're looking for, e.g. “Node.js developer in Lagos, 3+ years”.", text };
  const { filters, by } = await interpretSearch(ctx.email, text);
  const params = filtersToParams(filters);
  params.set("q", text.trim());
  params.set("via", by);
  redirect(`/recruit/find?${params.toString()}`);
}
