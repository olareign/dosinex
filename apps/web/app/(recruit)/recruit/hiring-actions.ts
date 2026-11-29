"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ItemInput, RoleInput, Stage, STAGE_LABEL, type ItemKind } from "@/content/assessments";
import { parsePlainQuestions, templateById } from "@/content/assessment-templates";
import { Slug } from "@/content/schemas";
import { TASK_BLANK } from "@/content/task-blanks";
import { recordActivity } from "@/lib/activity";
import { draftAssessment } from "@/lib/assessment-ai";
import { addToRole, confirmMark, markReplied, rerunCode, scheduleAssessment, suggest, undoReplied } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring, recruiters } from "@/lib/store";

/*
 * Roles, pipeline and assessments, from the recruiter's side. Each action re-checks the session and the plan: Server
 * Actions are public endpoints. Every store call is scoped to the signed-in recruiter, so another account's id finds
 * nothing and the answer is the same as for an id that does not exist.
 */

export type HiringResult =
  { ok: true; notice?: string; id?: string } | { ok: false; error: string; field?: Record<string, string> };

const EXPIRED = "Your free trial has ended. Choose a plan to keep going.";
const NOT_FOUND = "That was not found. It may have been removed.";
const Id = z.string().uuid();

async function active() {
  const ctx = await getRecruitContext();
  return ctx.access.active ? ctx : null;
}

const fieldErrors = (e: z.ZodError) =>
  Object.fromEntries(e.issues.map((i) => [String(i.path[0] ?? "form"), i.message]));

// ── Roles ──────────────────────────────────────────────────────────────────

export async function createRoleAction(_: HiringResult | null, form: FormData): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const parsed = RoleInput.safeParse({
    title: form.get("title"),
    place: form.get("place") ?? "",
    brief: form.get("brief") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "Check the highlighted field.", field: fieldErrors(parsed.error) };
  const id = randomUUID();
  await hiring().createRole(ctx.email, id, parsed.data, new Date());
  await recordActivity({ type: "recruiter", email: ctx.email, detail: `Opened a role: ${parsed.data.title}` });
  redirect(`/recruit/roles/${id}`);
}

export async function updateRoleAction(roleId: string, _: HiringResult | null, form: FormData): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const parsed = RoleInput.safeParse({
    title: form.get("title"),
    place: form.get("place") ?? "",
    brief: form.get("brief") ?? "",
  });
  if (!parsed.success) return { ok: false, error: "Check the highlighted field.", field: fieldErrors(parsed.error) };
  if (!Id.safeParse(roleId).success || !(await hiring().updateRole(ctx.email, roleId, parsed.data)))
    return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/roles/${roleId}`);
  return { ok: true, notice: "Role saved." };
}

export async function addToRoleAction(
  slug: unknown,
  roleId: unknown,
  stage: unknown = "saved",
  note: unknown = "",
): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const s = Slug.safeParse(slug);
  const r = Id.safeParse(roleId);
  const st = Stage.safeParse(stage);
  const n = z.string().trim().max(500, "Keep the note under 500 characters").safeParse(note);
  if (!s.success || !r.success || !st.success) return { ok: false, error: NOT_FOUND };
  if (!n.success)
    return {
      ok: false,
      error: n.error.issues[0]?.message ?? "Check the note.",
      field: { note: "Keep the note under 500 characters" },
    };
  const out = await addToRole(ctx.recruiter, r.data, s.data, st.data, new Date(), n.data);
  if (out === "GONE") return { ok: false, error: "This professional is no longer available in search." };
  if (out === "NO_ROLE") return { ok: false, error: NOT_FOUND };
  revalidatePath("/recruit", "layout");
  return {
    ok: true,
    notice: out === "exists" ? "Already in that role." : `Added. They are in ${STAGE_LABEL[st.data]}.`,
    id: out === "added" ? "added" : undefined,
  };
}

/** Adds several people to one role at once (the checkboxes on Find talent). People already in the role are left alone. */
export async function addManyToRoleAction(slugs: unknown, roleId: unknown): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const list = z.array(Slug).max(50).safeParse(slugs);
  const r = Id.safeParse(roleId);
  if (!list.success || !r.success || list.data.length === 0) return { ok: false, error: NOT_FOUND };
  let added = 0;
  for (const slug of list.data) {
    const out = await addToRole(ctx.recruiter, r.data, slug, "saved");
    if (out === "NO_ROLE") return { ok: false, error: NOT_FOUND };
    if (out === "added") added += 1;
  }
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: `${added} added${added < list.data.length ? ", the rest were already there" : ""}.` };
}

/** Keeps the recruiter's private note on a person in a role. */
export async function noteMemberAction(roleId: unknown, slug: unknown, note: unknown): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const r = Id.safeParse(roleId);
  const s = Slug.safeParse(slug);
  const n = z.string().trim().max(500).safeParse(note);
  if (!r.success || !s.success || !n.success) return { ok: false, error: "Keep the note under 500 characters." };
  if (!(await hiring().noteMember(ctx.email, r.data, s.data, n.data))) return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/roles/${r.data}`);
  return { ok: true, notice: "Note saved." };
}

export async function moveStageAction(roleId: unknown, slug: unknown, stage: unknown): Promise<HiringResult> {
  // Moving and tidying still work after the trial: a recruiter can always keep their own records straight.
  const ctx = await getRecruitContext();
  const r = Id.safeParse(roleId);
  const s = Slug.safeParse(slug);
  const st = Stage.safeParse(stage);
  if (!r.success || !s.success || !st.success) return { ok: false, error: NOT_FOUND };
  if (!(await hiring().moveMember(ctx.email, r.data, s.data, st.data, new Date())))
    return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/roles/${r.data}`);
  return { ok: true, notice: "Moved." };
}

export async function removeFromRoleAction(roleId: unknown, slug: unknown): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const r = Id.safeParse(roleId);
  const s = Slug.safeParse(slug);
  if (!r.success || !s.success || !(await hiring().removeMember(ctx.email, r.data, s.data)))
    return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/roles/${r.data}`);
  return { ok: true, notice: "Removed from this role." };
}

// ── Assessments: building ──────────────────────────────────────────────────

const Settings = z.object({
  title: z.string().trim().min(2, "Give it a title").max(160),
  instructions: z.string().trim().max(2000).default(""),
  timeLimitMin: z.coerce.number().int().min(5, "At least 5 minutes").max(240, "At most 240 minutes"),
  passMark: z.preprocess(
    (v) => (v === "" || v === null ? null : v),
    z.coerce.number().int().min(0).max(1000).nullable(),
  ),
  onePerScreen: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

/** Starts an assessment: drafted by the assistant from the brief, from a template, or empty. */
/** "New assessment" from the Assessments page: the person picks the role in the same form. */
export async function newAssessmentForRoleAction(prev: HiringResult | null, form: FormData): Promise<HiringResult> {
  const roleId = String(form.get("roleId") ?? "");
  if (!Id.safeParse(roleId).success) return { ok: false, error: "Choose the role this assessment is for." };
  return newAssessmentAction(roleId, prev, form);
}

export async function newAssessmentAction(
  roleId: string,
  _: HiringResult | null,
  form: FormData,
): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const role = Id.safeParse(roleId).success ? await hiring().getRole(ctx.email, roleId) : null;
  if (!role) return { ok: false, error: NOT_FOUND };
  const start = String(form.get("start") ?? "draft");
  const id = randomUUID();
  const now = new Date();
  let title = `${role.title} check`;
  let timeLimitMin = 45;
  let items: ItemInput[] = [];
  let notice = "Assessment created.";
  if (start === "draft") {
    const d = await draftAssessment(ctx.email, role);
    ({ title, timeLimitMin, items } = d);
    notice =
      d.by === "ai"
        ? "Drafted by the assistant from your brief. Check every question before sending."
        : "The assistant is not available, so we started you from a template. Edit it to fit the role.";
  } else if (start !== "blank") {
    const t = templateById(start);
    if (t) ({ title, timeLimitMin, items } = t);
  }
  await hiring().createAssessment(
    ctx.email,
    role.id,
    { id, title, instructions: "", timeLimitMin, passMark: null, onePerScreen: true },
    now,
  );
  for (const [k, it] of items.entries())
    await hiring().putItem(ctx.email, id, { ...it, id: randomUUID(), position: k });
  redirect(`/recruit/assessments/${id}?notice=${encodeURIComponent(notice)}`);
}

export async function saveSettingsAction(
  assessmentId: string,
  _: HiringResult | null,
  form: FormData,
): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const parsed = Settings.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "Check the highlighted field.", field: fieldErrors(parsed.error) };
  if (
    !Id.safeParse(assessmentId).success ||
    !(await hiring().updateAssessment(ctx.email, assessmentId, parsed.data, new Date()))
  )
    return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/assessments/${assessmentId}`);
  return { ok: true, notice: "Settings saved." };
}

export async function saveItemAction(
  assessmentId: unknown,
  itemId: unknown,
  position: unknown,
  raw: unknown,
): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const a = Id.safeParse(assessmentId);
  const i = Id.safeParse(itemId);
  const pos = z.number().int().min(0).max(200).safeParse(position);
  const item = ItemInput.safeParse(raw);
  if (!a.success || !i.success || !pos.success) return { ok: false, error: NOT_FOUND };
  if (!item.success) return { ok: false, error: item.error.issues[0]!.message, field: fieldErrors(item.error) };
  const out = await hiring().putItem(ctx.email, a.data, { ...item.data, id: i.data, position: pos.data });
  if (out === "locked")
    return { ok: false, error: "Someone has started this assessment, so its questions can no longer change." };
  if (!out) return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/assessments/${a.data}`);
  return { ok: true, notice: "Question saved." };
}

export async function deleteItemAction(assessmentId: unknown, itemId: unknown): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const a = Id.safeParse(assessmentId);
  const i = Id.safeParse(itemId);
  if (!a.success || !i.success) return { ok: false, error: NOT_FOUND };
  const out = await hiring().deleteItem(ctx.email, a.data, i.data);
  if (out === "locked")
    return { ok: false, error: "Someone has started this assessment, so its questions can no longer change." };
  if (!out) return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/assessments/${a.data}`);
  return { ok: true, notice: "Question deleted." };
}

export async function moveItemAction(
  assessmentId: unknown,
  itemId: unknown,
  direction: unknown,
): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const a = Id.safeParse(assessmentId);
  const i = Id.safeParse(itemId);
  if (!a.success || !i.success || (direction !== -1 && direction !== 1)) return { ok: false, error: NOT_FOUND };
  await hiring().moveItem(ctx.email, a.data, i.data, direction);
  revalidatePath(`/recruit/assessments/${a.data}`);
  return { ok: true };
}

const BLANK: Record<ItemKind, () => ItemInput> = {
  single: () => ({
    section: "",
    kind: "single",
    prompt: "",
    options: ["", ""],
    answerKey: { options: [0] },
    guide: [],
    points: 5,
  }),
  multi: () => ({
    section: "",
    kind: "multi",
    prompt: "",
    options: ["", "", ""],
    answerKey: { options: [0] },
    guide: [],
    points: 5,
  }),
  truefalse: () => ({
    section: "",
    kind: "truefalse",
    prompt: "",
    options: [],
    answerKey: { truth: true },
    guide: [],
    points: 5,
  }),
  gap: () => ({ section: "", kind: "gap", prompt: "", options: [], answerKey: { accept: [""] }, guide: [], points: 5 }),
  number: () => ({
    section: "",
    kind: "number",
    prompt: "",
    options: [],
    answerKey: { value: 0, tolerance: 0 },
    guide: [],
    points: 5,
  }),
  short: () => ({ section: "", kind: "short", prompt: "", options: [], answerKey: null, guide: [], points: 5 }),
  long: () => ({
    section: "",
    kind: "long",
    prompt: "",
    options: [],
    answerKey: null,
    guide: [{ text: "", points: 5 }],
    points: 5,
  }),
  file: () => ({
    section: "",
    kind: "file",
    prompt: "",
    options: [],
    answerKey: null,
    guide: [{ text: "", points: 10 }],
    points: 10,
  }),
  review: () => ({
    section: "",
    kind: "review",
    prompt: "",
    options: [],
    answerKey: null,
    guide: [{ text: "", points: 10 }],
    points: 10,
  }),
  ...TASK_BLANK,
};
export async function blankItem(kind: ItemKind): Promise<ItemInput> {
  return BLANK[kind]();
}

/** Adds questions drafted by the assistant, or parsed from pasted text. Both land as editable questions. */
export async function importItemsAction(
  assessmentId: string,
  _: HiringResult | null,
  form: FormData,
): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const a = Id.safeParse(assessmentId).success ? await hiring().getAssessment(ctx.email, assessmentId) : null;
  if (!a) return { ok: false, error: NOT_FOUND };
  if (await hiring().locked(a.id))
    return { ok: false, error: "Someone has started this assessment, so its questions can no longer change." };
  const text = String(form.get("text") ?? "").slice(0, 20000);
  const parsed = parsePlainQuestions(text);
  if (parsed.length === 0)
    return { ok: false, error: "Paste at least one question.", field: { text: "Paste at least one question" } };
  const start = (await hiring().items(a.id)).length;
  let added = 0;
  for (const it of parsed) {
    const ok = ItemInput.safeParse(it);
    const item = ok.success
      ? ok.data
      : {
          ...it,
          kind: "long" as const,
          options: [],
          answerKey: null,
          guide: [{ text: "Answers the question fully", points: 5 }],
        };
    await hiring().putItem(ctx.email, a.id, { ...item, id: randomUUID(), position: start + added });
    added += 1;
  }
  revalidatePath(`/recruit/assessments/${a.id}`);
  return {
    ok: true,
    notice: `${added} question${added === 1 ? "" : "s"} added. Check the correct answers before sending.`,
  };
}

export async function draftMoreAction(assessmentId: unknown): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const a = Id.safeParse(assessmentId).success ? await hiring().getAssessment(ctx.email, String(assessmentId)) : null;
  const role = a ? await hiring().getRole(ctx.email, a.roleId) : null;
  if (!a || !role) return { ok: false, error: NOT_FOUND };
  if (await hiring().locked(a.id))
    return { ok: false, error: "Someone has started this assessment, so its questions can no longer change." };
  const d = await draftAssessment(ctx.email, role);
  if (d.by !== "ai")
    return { ok: false, error: "The assistant is not available right now. Add questions yourself or use a template." };
  const start = (await hiring().items(a.id)).length;
  for (const [k, it] of d.items.slice(0, 5).entries())
    await hiring().putItem(ctx.email, a.id, { ...it, id: randomUUID(), position: start + k });
  revalidatePath(`/recruit/assessments/${a.id}`);
  return { ok: true, notice: "The assistant added questions at the end. Check each one." };
}

// ── Scheduling ─────────────────────────────────────────────────────────────

const Window = z.object({
  opensAt: z.string().min(10),
  closesAt: z.string().min(10),
  tz: z.coerce.number().int().min(-840).max(840),
});

/** datetime-local values arrive without a zone; the browser sends its offset so we store the moment it meant. */
const toIso = (local: string, offsetMin: number) =>
  new Date(new Date(`${local}:00Z`).getTime() + offsetMin * 60_000).toISOString();

export async function scheduleAction(
  assessmentId: string,
  _: HiringResult | null,
  form: FormData,
): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const w = Window.safeParse({ opensAt: form.get("opensAt"), closesAt: form.get("closesAt"), tz: form.get("tz") ?? 0 });
  if (!w.success)
    return {
      ok: false,
      error: "Choose when it opens and closes.",
      field: { closesAt: "Choose when it opens and closes" },
    };
  const opensAt = toIso(w.data.opensAt, w.data.tz);
  const closesAt = toIso(w.data.closesAt, w.data.tz);
  if (new Date(closesAt) <= new Date(opensAt))
    return { ok: false, error: "It must close after it opens.", field: { closesAt: "Must be after it opens" } };
  const slugs = form
    .getAll("slug")
    .map(String)
    .filter((s) => Slug.safeParse(s).success);
  const reminder = Number(form.get("reminderHours"));
  const out = await scheduleAssessment(ctx.recruiter, assessmentId, {
    slugs,
    opensAt,
    closesAt,
    message: String(form.get("message") ?? "").slice(0, 600),
    reminderHours: [0, 24, 48].includes(reminder) ? reminder : 24,
  });
  if (!out.ok) return { ok: false, error: out.error };
  await recordActivity({ type: "recruiter", email: ctx.email, detail: `Sent an assessment to ${out.sent} people` });
  redirect(
    `/recruit/assessments/${assessmentId}/results?notice=${encodeURIComponent(`Sent to ${out.sent} ${out.sent === 1 ? "person" : "people"}.`)}`,
  );
}

export async function extendAction(inviteId: unknown, minutes: unknown, reason: unknown): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const i = Id.safeParse(inviteId);
  const m = z.coerce.number().int().min(0).max(240).safeParse(minutes);
  const r = z.string().trim().min(2, "Say why, e.g. accessibility").max(200).safeParse(reason);
  if (!i.success || !m.success) return { ok: false, error: NOT_FOUND };
  if (!r.success) return { ok: false, error: r.error.issues[0]!.message };
  if (!(await hiring().extendInvite(ctx.email, i.data, m.data, r.data))) return { ok: false, error: NOT_FOUND };
  return { ok: true, notice: `Gave ${m.data} extra minutes.` };
}

// ── Marking ────────────────────────────────────────────────────────────────

export async function suggestAction(inviteId: unknown, itemId: unknown): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const i = Id.safeParse(inviteId);
  const it = Id.safeParse(itemId);
  if (!i.success || !it.success) return { ok: false, error: NOT_FOUND };
  const out = await suggest(ctx.recruiter, i.data, it.data);
  if (!out.ok) return out;
  revalidatePath(`/recruit/review/${i.data}`);
  return { ok: true, notice: "Suggestion ready. It counts only when you confirm a mark." };
}

export async function markAction(
  inviteId: unknown,
  itemId: unknown,
  points: unknown,
  comment: unknown,
): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const i = Id.safeParse(inviteId);
  const it = Id.safeParse(itemId);
  const p = z.coerce.number().safeParse(points);
  const c = z
    .string()
    .trim()
    .max(500)
    .safeParse(comment ?? "");
  if (!i.success || !it.success) return { ok: false, error: NOT_FOUND };
  if (!p.success) return { ok: false, error: "Give a mark as a number." };
  const out = await confirmMark(ctx.recruiter, i.data, it.data, p.data, c.success ? c.data : "");
  if (!out.ok) return out;
  revalidatePath(`/recruit/review/${i.data}`);
  return { ok: true, notice: "Mark saved." };
}

const Moved = z.array(z.object({ roleId: z.string().uuid(), from: Stage })).max(50);

/** The person answered by email: move them to Replied wherever they were waiting. Returns what moved, for Undo. */
export async function markRepliedAction(
  slug: unknown,
): Promise<{ ok: true; moved: { roleId: string; from: string }[]; notice: string } | { ok: false; error: string }> {
  const ctx = await getRecruitContext();
  const s = Slug.safeParse(slug);
  if (!s.success) return { ok: false, error: NOT_FOUND };
  const moved = await markReplied(ctx.recruiter, s.data);
  revalidatePath("/recruit", "layout");
  return {
    ok: true,
    moved,
    notice: moved.length
      ? `Moved to Replied in ${moved.length === 1 ? "one role" : `${moved.length} roles`}.`
      : "Already past Replied in every role, so nothing moved.",
  };
}

export async function undoRepliedAction(slug: unknown, moved: unknown): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const s = Slug.safeParse(slug);
  const m = Moved.safeParse(moved);
  if (!s.success || !m.success) return { ok: false, error: "Nothing to undo." };
  await undoReplied(ctx.recruiter, s.data, m.data);
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: "Put back." };
}

/** "Mark all read" on Notifications. */
export async function markNoticesSeenAction(): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  await recruiters().markNoticesSeen(ctx.email, new Date());
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: "All marked as read." };
}

const Profile = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your name (2 to 120 characters)")
    .max(120, "Keep your name under 120 characters"),
  company: z
    .string()
    .trim()
    .min(2, "Enter your company (2 to 120 characters)")
    .max(120, "Keep the company under 120 characters"),
});

/** Settings → Your profile: the name and company candidates see on messages and invitations. */
export async function saveRecruiterProfileAction(_: HiringResult | null, form: FormData): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const p = Profile.safeParse({ name: form.get("name"), company: form.get("company") });
  if (!p.success) return { ok: false, error: "Check the highlighted field.", field: fieldErrors(p.error) };
  if (ctx.recruiter.isDemo) return { ok: false, error: "This is a demo account, so the profile cannot be changed." };
  await recruiters().updateProfile(ctx.email, p.data.name, p.data.company);
  revalidatePath("/recruit", "layout");
  return { ok: true, notice: "Saved. Candidates see this name and company from now on." };
}

// ── Strict checks, the skill badge and other reviewers ─────────────────────

const StrictInput = z.object({
  camera: z.boolean(),
  screen: z.boolean(),
  badgeSkill: z.string().trim().max(60, "Keep the skill under 60 characters"),
});

export async function saveStrictAction(assessmentId: unknown, raw: unknown): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const a = Id.safeParse(assessmentId);
  const p = StrictInput.safeParse(raw);
  if (!a.success) return { ok: false, error: NOT_FOUND };
  if (!p.success) return { ok: false, error: p.error.issues[0]!.message, field: fieldErrors(p.error) };
  const out = await hiring().setStrict(
    ctx.email,
    a.data,
    { camera: p.data.camera, screen: p.data.screen },
    p.data.badgeSkill,
    new Date(),
  );
  if (out === "locked")
    return { ok: false, error: "Someone has started this assessment, so its checks can no longer change." };
  if (!out) return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/assessments/${a.data}`);
  return { ok: true, notice: "Saved." };
}

export async function addReviewerAction(assessmentId: unknown, email: unknown): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const a = Id.safeParse(assessmentId);
  const e = z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter their work email, e.g. ada@company.com")
    .max(254)
    .safeParse(email);
  if (!a.success) return { ok: false, error: NOT_FOUND };
  if (!e.success) return { ok: false, error: e.error.issues[0]!.message, field: { email: e.error.issues[0]!.message } };
  const out = await hiring().addReviewer(ctx.email, a.data, e.data, new Date());
  if (out === false) return { ok: false, error: NOT_FOUND };
  if (out === "self")
    return { ok: false, error: "You already review your own assessment.", field: { email: "That is you" } };
  if (out === "no-account")
    return {
      ok: false,
      error: "There is no recruiter account with that email. Ask them to sign up as a recruiter first, then add them.",
      field: { email: "No recruiter account with this email" },
    };
  revalidatePath(`/recruit/assessments/${a.data}`);
  return {
    ok: true,
    notice:
      out === "exists" ? "They already review this assessment." : "Added. They can now see the results and give marks.",
  };
}

export async function removeReviewerAction(assessmentId: unknown, email: unknown): Promise<HiringResult> {
  const ctx = await active();
  if (!ctx) return { ok: false, error: EXPIRED };
  const a = Id.safeParse(assessmentId);
  if (!a.success || typeof email !== "string") return { ok: false, error: NOT_FOUND };
  if (!(await hiring().removeReviewer(ctx.email, a.data, email.toLowerCase()))) return { ok: false, error: NOT_FOUND };
  revalidatePath(`/recruit/assessments/${a.data}`);
  return { ok: true, notice: "Removed. Their marks so far stay in the record." };
}

export async function rerunCodeAction(inviteId: unknown, itemId: unknown): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const i = Id.safeParse(inviteId);
  const it = Id.safeParse(itemId);
  if (!i.success || !it.success) return { ok: false, error: NOT_FOUND };
  const out = await rerunCode(ctx.recruiter, i.data, it.data);
  if (!out.ok) return out;
  revalidatePath(`/recruit/review/${i.data}`);
  return { ok: true };
}

const PinInput = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  note: z.string().trim().min(1, "Write a note for this pin").max(500, "Keep it under 500 characters"),
});

/** A reviewer's comment pinned on a design answer. Owner and reviewers only; append-only. */
export async function addPinAction(
  inviteId: unknown,
  itemId: unknown,
  x: unknown,
  y: unknown,
  note: unknown,
): Promise<HiringResult> {
  const ctx = await getRecruitContext();
  const i = Id.safeParse(inviteId);
  const it = Id.safeParse(itemId);
  const p = PinInput.safeParse({ x, y, note });
  if (!i.success || !it.success) return { ok: false, error: NOT_FOUND };
  if (!p.success) return { ok: false, error: p.error.issues[0]!.message };
  const acc = await hiring().inviteAccess(ctx.email, i.data);
  const item = acc
    ? (await hiring().items(acc.invite.assessmentId)).find((x) => x.id === it.data && x.kind === "design")
    : null;
  if (!acc || !item || acc.invite.status !== "submitted") return { ok: false, error: NOT_FOUND };
  await hiring().addPin(i.data, it.data, ctx.email, p.data.x, p.data.y, p.data.note, randomUUID(), new Date());
  revalidatePath(`/recruit/review/${i.data}`);
  return { ok: true };
}
