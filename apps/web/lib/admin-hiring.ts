import "server-only";
import { effectiveStatus, score, type InviteStatus, type Item, type Score } from "@/content/assessments";
import { PRODUCTS } from "@/content/billing";
import { audit, type DeleteResult } from "./admin";
import { settleMine } from "./billing-api";
import { SiteError } from "./site";
import { adminAccounts, adminHiring, credentialStore, hiring } from "./store";
import type { AdminAssessment, AdminInvite, AdminPayment, AdminRecruiter } from "./store/admin-hiring";
import type { Actor } from "./store/admins";

/*
 * Recruiters, assessments and payments in the admin console. As in lib/admin.ts, every change is recorded under the
 * admin who made it, and authorisation is not here: the pages and Server Actions call `requireAdmin` first.
 */

async function recruiterOrThrow(id: string, now = new Date()): Promise<AdminRecruiter> {
  const recruiter = await adminHiring().recruiter(id, now);
  if (!recruiter) throw new SiteError("NOT_FOUND", "No such recruiter");
  return recruiter;
}

const named = (r: AdminRecruiter) => `${r.name}, ${r.company}`;

export async function getRecruiterDetail(id: string, now = new Date()) {
  const recruiter = await adminHiring().recruiter(id, now);
  if (!recruiter) return null;
  const [roles, assessments, payments] = await Promise.all([
    adminHiring().rolesOf(recruiter.email),
    adminHiring().assessments({ recruiterEmail: recruiter.email, page: 0, pageSize: 50 }, now),
    adminHiring().paymentsOf(recruiter.email, 10),
  ]);
  return { recruiter, roles, assessments, payments };
}

export async function setRecruiterSuspended(id: string, suspended: boolean, actor: Actor): Promise<boolean> {
  const r = await recruiterOrThrow(id);
  if (!(await adminHiring().setSuspended(r.email, suspended ? new Date() : null))) return false;
  await audit(
    actor,
    suspended ? "suspend" : "restore",
    suspended ? "Suspended a recruiter" : "Restored a recruiter",
    undefined,
    named(r),
  );
  return true;
}

export async function signOutRecruiter(id: string, actor: Actor): Promise<void> {
  const r = await recruiterOrThrow(id);
  await credentialStore().bumpEpoch(r.email);
  await audit(actor, "sign_out", "Signed a recruiter out everywhere", undefined, named(r));
}

export async function giveRecruiterDays(id: string, days: number, actor: Actor): Promise<string> {
  const r = await recruiterOrThrow(id);
  const until = await adminHiring().giveDays(r.email, days, new Date());
  if (!until) throw new SiteError("NOT_FOUND", "No such recruiter");
  await audit(actor, "plan", `Gave a recruiter ${days} free days`, undefined, named(r));
  return until;
}

export async function deleteRecruiter(id: string, actor: Actor): Promise<DeleteResult> {
  const r = await adminHiring().recruiter(id, new Date());
  if (!r) return { ok: false, reason: "NOT_FOUND" };
  if (await adminAccounts().byEmail(r.email)) return { ok: false, reason: "ADMIN" };
  await adminHiring().purgeRecruiter(r.email);
  await audit(actor, "delete_account", "Deleted a recruiter account", undefined, named(r));
  return { ok: true };
}

export type AssessmentPerson = Omit<AdminInvite, "status"> & { status: InviteStatus; score: Score | null };
export type AssessmentDetail = {
  assessment: AdminAssessment;
  questions: Pick<Item, "id" | "kind" | "prompt" | "points" | "section">[];
  people: AssessmentPerson[];
};

/** Reading never changes anything: an attempt whose time ran out only reads as submitted here. */
export async function getAssessmentDetail(id: string, now = new Date()): Promise<AssessmentDetail | null> {
  const assessment = await adminHiring().assessment(id, now);
  if (!assessment) return null;
  const [items, invites] = await Promise.all([hiring().items(id), adminHiring().invites(id)]);
  const [marks, full] = await Promise.all([
    hiring().marksOfMany(invites.map((i) => i.id)),
    invites.length ? hiring().invitesOf(id) : [],
  ]);
  const owner = full[0]?.recruiterEmail ?? "";
  return {
    assessment,
    questions: items.map(({ id: itemId, kind, prompt, points, section }) => ({
      id: itemId,
      kind,
      prompt,
      points,
      section,
    })),
    people: invites.map((i) => {
      const status = effectiveStatus(i, assessment, now);
      return { ...i, status, score: status === "submitted" ? score(items, marks.get(i.id) ?? [], owner) : null };
    }),
  };
}

export async function closeAssessment(id: string, actor: Actor): Promise<boolean> {
  const now = new Date();
  const a = await adminHiring().assessment(id, now);
  if (!a) throw new SiteError("NOT_FOUND", "No such assessment");
  if (!(await adminHiring().closeAssessment(id, now))) return false;
  await audit(actor, "close", "Closed an assessment", undefined, `${a.title}, ${a.company}`);
  return true;
}

/** What Paystack said, in words. The API asks Paystack itself; nothing an admin types can mark a payment as paid. */
export async function checkPayment(reference: string, actor: Actor): Promise<string> {
  const p: AdminPayment | null = await adminHiring().payment(reference);
  if (!p) throw new SiteError("NOT_FOUND", "No such payment");
  const result = await settleMine(p.email, reference);
  const product = PRODUCTS[p.product].name;
  const words = {
    paid: `Paid. ${product} is now on for ${p.name}.`,
    already: "This payment already has an answer.",
    failed: "Paystack says it was not completed. No money was taken.",
    pending: "Paystack has no final answer yet, or payments are off here. Try again later.",
    review: "Paystack reported a different amount or currency. Look it up in Paystack before doing anything.",
    unknown: "Paystack payment not found for this account.",
  }[result.state];
  if (result.state === "paid" || result.state === "failed" || result.state === "review")
    await audit(actor, "payment", `Checked a payment with Paystack: ${result.state}`, undefined, reference);
  return words;
}

export type { AdminAssessment, AdminPayment, AdminRecruiter };
