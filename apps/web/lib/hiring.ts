import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  ALERT_AT,
  allowanceWindow,
  AnswerValue,
  attemptDeadline,
  autoMark,
  effectiveStatus,
  EVENT_TEXT,
  FOUL_KINDS,
  GRACE_MS,
  isAnswered,
  latestSuggestion,
  score,
  type EventKind,
  type InviteStatus,
  type Item,
  type Score,
  type Stage,
} from "@/content/assessments";
import { parsePlainQuery, searchCandidates, type Candidate } from "@/content/discovery";
import { isDemoSlug } from "@/content/schemas";
import type { RecruiterRecord } from "./store/recruiters";
import { suggestMark } from "./assessment-ai";
import { discoverableCandidate, discoverableCandidates } from "./discovery";
import { formatWhen } from "./dates";
import { sendEmail } from "./email";
import { publicSiteUrl } from "./env";
import { hiring, leads, recruiters, users } from "./store";
import type { AssessmentRecord, InviteRecord } from "./store/hiring";

/*
 * Roles, pipelines and assessments: the rules that need more than one store, AI or email. Server Actions call these
 * after checking who is signed in; every function here takes the signed-in recruiter's email or the candidate's own
 * page address and only touches rows that belong to it.
 */

// ── People ─────────────────────────────────────────────────────────────────

/** Everyone the recruiter may see, by page address. Someone who stops being findable drops out of this map. */
export async function peopleFor(demo: boolean): Promise<Map<string, Candidate>> {
  return new Map((await discoverableCandidates(demo)).map((c) => [c.slug, c]));
}

export async function addToRole(
  r: RecruiterRecord,
  roleId: string,
  slug: string,
  stage: Stage,
  now = new Date(),
  note = "",
) {
  if (!(await discoverableCandidate(slug, r.isDemo))) return "GONE" as const;
  const added = await hiring().addMember(r.email, roleId, slug, stage, note, now);
  return added === false ? ("NO_ROLE" as const) : added;
}

// ── Scheduling ─────────────────────────────────────────────────────────────

export type ScheduleOutcome = { ok: true; sent: number } | { ok: false; error: string };

export async function scheduleAssessment(
  r: RecruiterRecord,
  assessmentId: string,
  args: { slugs: string[]; opensAt: string; closesAt: string; message?: string; reminderHours?: number },
  now = new Date(),
): Promise<ScheduleOutcome> {
  const a = await hiring().getAssessment(r.email, assessmentId);
  if (!a) return { ok: false, error: "That assessment was not found." };
  if ((await hiring().items(a.id)).length === 0)
    return { ok: false, error: "Add at least one question before sending." };
  if (new Date(args.closesAt) <= now) return { ok: false, error: "Choose a closing time in the future." };
  const members = new Set((await hiring().members(r.email, a.roleId)).map((m) => m.slug));
  const people = await peopleFor(r.isDemo);
  const slugs = [...new Set(args.slugs)].filter((s) => members.has(s) && people.has(s));
  if (slugs.length === 0) return { ok: false, error: "Choose at least one person from this role." };
  const w = allowanceWindow(r, now);
  const result = await hiring().schedule(r.email, a.id, {
    opensAt: args.opensAt,
    closesAt: args.closesAt,
    message: (args.message ?? "").trim().slice(0, 600),
    reminderHours: args.reminderHours ?? 24,
    slugs,
    ids: slugs.map(() => randomUUID()),
    since: w.from,
    limit: w.limit,
    now,
  });
  if (!result.ok)
    return {
      ok: false,
      error:
        result.left === 0
          ? `You have used all ${w.limit} assessment candidates for this ${w.resetsAt ? "month" : "trial"}.`
          : `Only ${result.left} more ${result.left === 1 ? "person" : "people"} this ${w.resetsAt ? "month" : "trial"}. Choose fewer people.`,
    };
  // After the invitations are saved: email each person. A failed email never undoes the invitation, and the demo never
  // emails anyone. The invitation is also on their dashboard.
  if (!r.isDemo) {
    for (const slug of slugs) {
      if (isDemoSlug(slug)) continue;
      void notifyInvited(slug, r, a).catch((err) =>
        console.error("[hiring] invitation email failed:", err instanceof Error ? err.message : err),
      );
    }
  }
  return { ok: true, sent: result.sent };
}

async function notifyInvited(slug: string, r: RecruiterRecord, a: AssessmentRecord) {
  const owner = await users().getBySlug(slug);
  if (!owner) return;
  const link = new URL("/dashboard/assessments", publicSiteUrl()).toString();
  const closes = a.closesAt ? formatWhen(a.closesAt) : "";
  const note = a.inviteMessage ? `\n\n${r.name} wrote:\n${a.inviteMessage}` : "";
  const text = `${r.name} at ${r.company} invited you to an assessment: ${a.title} (${a.timeLimitMin} minutes).${note}\n\nOpen it before ${closes} to accept or decline:\n${link}\n\nYou choose whether to take it. Your phone and email are never shared with them.`;
  await sendEmail({
    to: owner.email,
    subject: `${r.company} invited you to an assessment`,
    text,
    html: `<p>${escape(r.name)} at ${escape(r.company)} invited you to an assessment: <b>${escape(a.title)}</b> (${a.timeLimitMin} minutes).</p>${a.inviteMessage ? `<blockquote>${escape(a.inviteMessage)}</blockquote>` : ""}<p><a href="${link}">Open it on Dosinex</a> before ${escape(closes)} to accept or decline.</p><p>You choose whether to take it. Your phone and email are never shared with them.</p>`,
  });
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ── Finishing an attempt ───────────────────────────────────────────────────

/**
 * Locks an attempt and marks what can be marked automatically. Runs once: a second call (a double submit, or the
 * results page noticing the time ran out) finds it already submitted and does nothing.
 */
export async function finishAttempt(inviteId: string, auto: boolean, now = new Date()): Promise<boolean> {
  if (!(await hiring().submit(inviteId, now))) return false;
  const inv = await hiring().inviteUnscoped(inviteId);
  if (!inv) return true;
  const [items, answers] = await Promise.all([hiring().items(inv.assessmentId), hiring().answers(inviteId)]);
  for (const it of items) {
    const pts = autoMark(it, answers.get(it.id) ?? null);
    if (pts !== null) await hiring().addMark(inviteId, it.id, { points: pts, source: "auto" }, now);
  }
  await hiring().logEvent(inviteId, auto ? "auto_submitted" : "submitted", "", now);
  return true;
}

/** Finishes any attempt whose time ran out, so results never show someone as "in progress" forever. */
async function settleExpired(a: AssessmentRecord, invites: InviteRecord[], now: Date) {
  for (const inv of invites) {
    if (inv.status === "in_progress" && effectiveStatus(inv, a, now) === "submitted")
      await finishAttempt(inv.id, true, now);
  }
}

// ── Results ────────────────────────────────────────────────────────────────

export type ResultRow = {
  invite: InviteRecord;
  status: InviteStatus;
  person: Candidate | null;
  score: Score | null;
  minutes: number | null;
  foul: number;
};

export async function results(r: RecruiterRecord, assessmentId: string, now = new Date()) {
  const a = await hiring().getAssessment(r.email, assessmentId);
  if (!a) return null;
  let invites = await hiring().invites(r.email, a.id);
  await settleExpired(a, invites, now);
  invites = await hiring().invites(r.email, a.id);
  const [items, people] = await Promise.all([hiring().items(a.id), peopleFor(r.isDemo)]);
  const rows: ResultRow[] = [];
  for (const inv of invites) {
    const status = effectiveStatus(inv, a, now);
    const [marks, events] = await Promise.all([hiring().marks(inv.id), hiring().events(inv.id)]);
    rows.push({
      invite: inv,
      status,
      person: people.get(inv.slug) ?? null,
      score: status === "submitted" ? score(items, marks) : null,
      minutes:
        inv.startedAt && (inv.submittedAt || status === "in_progress")
          ? Math.round(
              ((inv.submittedAt ? new Date(inv.submittedAt) : now).getTime() - new Date(inv.startedAt).getTime()) /
                60_000,
            )
          : null,
      foul: events.filter((e) => FOUL_KINDS.includes(e.kind)).length,
    });
  }
  return { assessment: a, items, rows };
}

export async function reviewData(r: RecruiterRecord, inviteId: string, now = new Date()) {
  const inv = await hiring().invite(r.email, inviteId);
  if (!inv) return null;
  const a = await hiring().getAssessment(r.email, inv.assessmentId);
  if (!a) return null;
  if (inv.status === "in_progress" && effectiveStatus(inv, a, now) === "submitted")
    await finishAttempt(inv.id, true, now);
  const fresh = (await hiring().invite(r.email, inviteId))!;
  const [items, answers, marks, events, people] = await Promise.all([
    hiring().items(a.id),
    hiring().answers(inviteId),
    hiring().marks(inviteId),
    hiring().events(inviteId),
    peopleFor(r.isDemo),
  ]);
  const files = new Map<string, { id: string; name: string; size: number }[]>();
  for (const it of items) {
    if (it.kind === "file" || it.kind === "review") files.set(it.id, await hiring().filesForItem(it.id, inviteId));
  }
  return {
    invite: fresh,
    assessment: a,
    items,
    answers,
    marks,
    events,
    person: people.get(inv.slug) ?? null,
    files,
    score: score(items, marks),
  };
}

const answerText = (it: Item, v: AnswerValue | undefined): string => {
  if (!v) return "";
  if ("text" in v) return v.text;
  if ("choice" in v) return v.choice.map((i) => it.options[i] ?? "").join("; ");
  if ("truth" in v) return v.truth ? "True" : "False";
  if ("number" in v) return v.number === null ? "" : String(v.number);
  return "";
};

/** Asks the assistant for a mark and keeps it as a suggestion. It does not count until the recruiter confirms. */
export async function suggest(r: RecruiterRecord, inviteId: string, itemId: string, now = new Date()) {
  const data = await reviewData(r, inviteId, now);
  const it = data?.items.find((i) => i.id === itemId);
  if (!data || !it || data.invite.status !== "submitted")
    return { ok: false as const, error: "That answer was not found." };
  if (it.kind === "file")
    return {
      ok: false as const,
      error: "Open the file and mark it yourself. The assistant does not read uploaded files yet.",
    };
  const s = await suggestMark(r.email, it, answerText(it, data.answers.get(it.id)));
  if (!s) return { ok: false as const, error: "The assistant is not available right now. You can mark it yourself." };
  await hiring().addMark(
    inviteId,
    itemId,
    { points: s.points, source: "ai", quote: s.quote, confidence: s.confidence, comment: s.reason },
    now,
  );
  return { ok: true as const };
}

export async function confirmMark(
  r: RecruiterRecord,
  inviteId: string,
  itemId: string,
  points: number,
  comment: string,
  now = new Date(),
) {
  const inv = await hiring().invite(r.email, inviteId);
  if (!inv || inv.status !== "submitted")
    return { ok: false as const, error: "Marks can be given once the answers are submitted." };
  const it = (await hiring().items(inv.assessmentId)).find((i) => i.id === itemId);
  if (!it) return { ok: false as const, error: "That question was not found." };
  if (!(points >= 0 && points <= it.points))
    return { ok: false as const, error: `Give a mark from 0 to ${it.points}.` };
  await hiring().addMark(inviteId, itemId, { points, source: "recruiter", comment }, now);
  return { ok: true as const };
}

export { latestSuggestion };

// ── The candidate's side ───────────────────────────────────────────────────

export async function myInvites(slug: string, now = new Date()) {
  const list = await hiring().invitesForSlug(slug);
  return list.map((i) => ({ ...i, effective: effectiveStatus(i, i.assessment, now) }));
}

export async function myInvite(slug: string, inviteId: string, now = new Date()) {
  const inv = await hiring().inviteForSlug(slug, inviteId);
  if (!inv) return null;
  if (inv.status === "in_progress" && effectiveStatus(inv, inv.assessment, now) === "submitted") {
    await finishAttempt(inv.id, true, now);
    return { ...(await hiring().inviteForSlug(slug, inviteId))!, effective: "submitted" as InviteStatus };
  }
  return { ...inv, effective: effectiveStatus(inv, inv.assessment, now) };
}

export type Attempt = NonNullable<Awaited<ReturnType<typeof myInvite>>>;

/** The deadline for an attempt in progress, or null. */
export const deadlineOf = (inv: Attempt): Date | null =>
  inv.startedAt ? attemptDeadline(inv.startedAt, inv.assessment.timeLimitMin, inv.extraMinutes) : null;

/** Is this attempt open for writing right now (in progress, before the deadline plus a short grace)? */
export function writable(inv: Attempt, now: Date): boolean {
  const d = deadlineOf(inv);
  return inv.effective === "in_progress" && d !== null && now.getTime() <= d.getTime() + GRACE_MS;
}

export async function startAttempt(slug: string, inviteId: string, now = new Date()) {
  const inv = await myInvite(slug, inviteId, now);
  if (!inv) return { ok: false as const, error: "That assessment was not found." };
  if (inv.effective === "in_progress") return { ok: true as const };
  if (inv.effective !== "invited" && inv.effective !== "accepted")
    return { ok: false as const, error: "This assessment can no longer be started." };
  if (inv.assessment.opensAt && new Date(inv.assessment.opensAt) > now)
    return { ok: false as const, error: "This assessment has not opened yet." };
  if (!(await hiring().start(slug, inviteId, now)))
    return { ok: false as const, error: "This assessment can no longer be started." };
  await hiring().logEvent(inviteId, "started", "", now);
  return { ok: true as const };
}

export async function saveAnswer(slug: string, inviteId: string, itemId: string, raw: unknown, now = new Date()) {
  const inv = await myInvite(slug, inviteId, now);
  if (!inv || !writable(inv, now))
    return { ok: false as const, error: "Time is up. Your saved answers were submitted." };
  const it = (await hiring().items(inv.assessmentId)).find((i) => i.id === itemId);
  const v = AnswerValue.safeParse(raw);
  if (!it || !v.success || !fits(it, v.data)) return { ok: false as const, error: "That answer could not be saved." };
  await hiring().saveAnswer(inviteId, itemId, v.data, now);
  return { ok: true as const };
}

/** An answer must have the shape its question expects (a choice for a choice question, and so on). */
function fits(it: Item, v: AnswerValue): boolean {
  switch (it.kind) {
    case "single":
      return "choice" in v && v.choice.length <= 1 && v.choice.every((i) => i < it.options.length);
    case "multi":
      return "choice" in v && v.choice.every((i) => i < it.options.length);
    case "truefalse":
      return "truth" in v;
    case "number":
      return "number" in v;
    case "file":
      return "fileId" in v;
    default:
      return "text" in v;
  }
}

export type EventOutcome = { count: number; alertAt: number };

/** Records what happened during an attempt. On the third recorded event the recruiter is told straight away. */
export async function logEvent(
  slug: string,
  inviteId: string,
  kind: EventKind,
  detail: string,
  now = new Date(),
): Promise<EventOutcome | null> {
  const inv = await myInvite(slug, inviteId, now);
  if (!inv || inv.effective !== "in_progress") return null;
  if (!FOUL_KINDS.includes(kind) && kind !== "offline") return null;
  await hiring().logEvent(inviteId, kind, detail, now);
  const count = (await hiring().events(inviteId)).filter((e) => FOUL_KINDS.includes(e.kind)).length;
  if (count >= ALERT_AT && (await hiring().markAlerted(inviteId, now)) && !isDemoSlug(slug)) {
    void alertRecruiter(inv, count).catch((err) =>
      console.error("[hiring] alert email failed:", err instanceof Error ? err.message : err),
    );
  }
  return { count, alertAt: ALERT_AT };
}

async function alertRecruiter(inv: Attempt, count: number) {
  const link = new URL(`/recruit/review/${inv.id}`, publicSiteUrl()).toString();
  await sendEmail({
    to: inv.recruiterEmail,
    subject: `Integrity notes on ${inv.assessment.title}`,
    text: `${count} events have been recorded for one person taking ${inv.assessment.title}. This is not an automatic fail; see the timeline before deciding:\n${link}`,
    html: `<p>${count} events have been recorded for one person taking <b>${escape(inv.assessment.title)}</b>. This is not an automatic fail; <a href="${link}">see the timeline</a> before deciding.</p>`,
  });
}

export async function submitAttempt(slug: string, inviteId: string, now = new Date()) {
  const inv = await myInvite(slug, inviteId, now);
  if (!inv) return { ok: false as const, error: "That assessment was not found." };
  if (inv.effective === "submitted") return { ok: true as const };
  if (inv.effective !== "in_progress") return { ok: false as const, error: "This assessment was not started." };
  await finishAttempt(inviteId, false, now);
  return { ok: true as const };
}

export async function progressOf(inv: Attempt) {
  const [items, answers] = await Promise.all([hiring().items(inv.assessmentId), hiring().answers(inv.id)]);
  return { items, answers, answered: items.filter((i) => isAnswered(answers.get(i.id))).length };
}

export const EVENT_WORDS = EVENT_TEXT;

// ── The recruiter's Home ───────────────────────────────────────────────────

export type TodoItem = {
  key: string;
  slug?: string;
  name: string;
  text: string;
  tag: "replied" | "follow-up" | "mark" | "gone";
  href: string;
  action: string;
};

/** A message with no reply this long is due a follow-up. */
export const FOLLOW_UP_DAYS = 5;

/**
 * What needs the recruiter today, built from their own records: replies to answer, follow-ups after five quiet days,
 * written answers waiting for a mark, and people who stopped being findable. Oldest first.
 */
export async function homeFor(r: RecruiterRecord, now = new Date()) {
  const [roles, people] = await Promise.all([hiring().listRoles(r.email), peopleFor(r.isDemo)]);
  const open = roles.filter((x) => !x.closedAt);
  const todo: (TodoItem & { at: string })[] = [];
  const memberLists = await Promise.all(
    open.map(async (role) => ({ role, members: await hiring().members(r.email, role.id) })),
  );
  const inRole = new Map<string, Set<string>>();
  for (const { role, members } of memberLists) {
    inRole.set(role.id, new Set(members.map((m) => m.slug)));
    for (const m of members) {
      const p = people.get(m.slug);
      const name = p?.name ?? m.slug;
      const href = `/recruit/roles/${role.id}`;
      if (!p && m.stage !== "hired" && m.stage !== "not_a_fit")
        todo.push({
          key: `g-${role.id}-${m.slug}`,
          name,
          text: `${role.title} · no longer available in search`,
          tag: "gone",
          href,
          action: "Open role",
          at: m.stageAt,
        });
      else if (m.stage === "replied")
        todo.push({
          key: `r-${role.id}-${m.slug}`,
          slug: m.slug,
          name: `${name} replied`,
          text: `${role.title} · answer them or move them on`,
          tag: "replied",
          href,
          action: "Open",
          at: m.stageAt,
        });
      else if (m.stage === "contacted" && now.getTime() - new Date(m.stageAt).getTime() > FOLLOW_UP_DAYS * 86_400_000)
        todo.push({
          key: `f-${role.id}-${m.slug}`,
          slug: m.slug,
          name: `Follow up with ${name}`,
          text: `${role.title} · contacted over ${FOLLOW_UP_DAYS} days ago`,
          tag: "follow-up",
          href: `/recruit/candidates/${m.slug}`,
          action: "Message",
          at: m.stageAt,
        });
    }
  }
  let toMark = 0;
  const assessmentRows: {
    id: string;
    title: string;
    roleTitle: string;
    waiting: number;
    submitted: number;
    sent: number;
  }[] = [];
  for (const role of open) {
    for (const a of (await hiring().listAssessments(r.email, role.id)).filter((x) => x.closesAt).slice(0, 3)) {
      const res = await results(r, a.id, now);
      if (!res) continue;
      const waiting = res.rows.filter((x) => x.score && x.score.waiting > 0).length;
      toMark += waiting;
      assessmentRows.push({
        id: a.id,
        title: a.title,
        roleTitle: role.title,
        waiting,
        submitted: res.rows.filter((x) => x.status === "submitted").length,
        sent: res.rows.length,
      });
      if (waiting)
        todo.push({
          key: `m-${a.id}`,
          name: `${waiting} ${waiting === 1 ? "answer" : "answers"} to mark`,
          text: `${a.title} · ${role.title}`,
          tag: "mark",
          href: `/recruit/assessments/${a.id}/results`,
          action: "Mark",
          at: a.closesAt ?? a.createdAt,
        });
    }
  }
  // Most urgent first: someone waiting on an answer, then follow-ups, then marking; oldest first within each.
  const RANK = { replied: 0, "follow-up": 1, mark: 2, gone: 3 } as const;
  todo.sort((a, b) => RANK[a.tag] - RANK[b.tag] || a.at.localeCompare(b.at));
  const replies = todo.filter((t) => t.tag === "replied").length;
  const followUps = todo.filter((t) => t.tag === "follow-up").length;
  const messaged = new Set((await leads().bySender(r.email, 500)).map((m) => m.slug));
  const answered = new Set(
    memberLists.flatMap(({ members }) => members.filter((m) => ANSWERED.includes(m.stage)).map((m) => m.slug)),
  );
  const reply = { messaged: messaged.size, answered: [...messaged].filter((s) => answered.has(s)).length };
  return { roles: open, memberLists, inRole, people, todo, toMark, assessmentRows, replies, followUps, reply };
}

/** People who match a role's brief and are not in it yet, best match first. Nothing is stored: it is the live search. */
export function suggestionsFor(brief: string, pool: Map<string, Candidate>, already: Set<string>, limit = 3) {
  if (!brief.trim()) return [];
  return searchCandidates(
    [...pool.values()].filter((c) => !already.has(c.slug)),
    parsePlainQuery(brief),
  ).slice(0, limit);
}

// ── Messages, replies and the shortlist ────────────────────────────────────

/** Stages that mean the person answered, or went further than that. */
export const ANSWERED: readonly Stage[] = ["replied", "interviewing", "offer", "hired"];

/**
 * After a message is sent, everyone still in Saved moves to Contacted, in every open role they are in. Returns the roles
 * moved, so the screen can offer Undo. Only the recruiter's own pipeline changes.
 */
export async function markContacted(r: RecruiterRecord, slug: string, now = new Date()) {
  const moved: string[] = [];
  for (const role of await hiring().rolesFor(r.email, slug))
    if (role.stage === "saved" && (await hiring().moveMember(r.email, role.roleId, slug, "contacted", now)))
      moved.push(role.roleId);
  return moved;
}

/** Undo for the above: only people still in Contacted go back, so a later move is never overwritten. */
export async function undoContacted(r: RecruiterRecord, slug: string, roleIds: string[], now = new Date()) {
  for (const role of await hiring().rolesFor(r.email, slug))
    if (role.stage === "contacted" && roleIds.includes(role.roleId))
      await hiring().moveMember(r.email, role.roleId, slug, "saved", now);
}

/**
 * "Mark replied": the person answered by email, so everyone still in Saved or Contacted moves to Replied in every open
 * role they are in. Returns the roles and the stage each came from, so Undo can put back exactly those.
 */
export async function markReplied(r: RecruiterRecord, slug: string, now = new Date()) {
  const moved: { roleId: string; from: Stage }[] = [];
  for (const role of await hiring().rolesFor(r.email, slug))
    if (
      (role.stage === "saved" || role.stage === "contacted") &&
      (await hiring().moveMember(r.email, role.roleId, slug, "replied", now))
    )
      moved.push({ roleId: role.roleId, from: role.stage });
  return moved;
}

/** Undo for "Mark replied": only people still in Replied go back, so a later move is never overwritten. */
export async function undoReplied(
  r: RecruiterRecord,
  slug: string,
  moved: { roleId: string; from: Stage }[],
  now = new Date(),
) {
  for (const role of await hiring().rolesFor(r.email, slug)) {
    const m = moved.find((x) => x.roleId === role.roleId);
    if (m && role.stage === "replied") await hiring().moveMember(r.email, role.roleId, slug, m.from, now);
  }
}

/** Messages the recruiter has sent, newest first, each with where the person is now. */
export async function messagesFor(r: RecruiterRecord, now = new Date()) {
  const [sent, people] = await Promise.all([leads().bySender(r.email, 200), peopleFor(r.isDemo)]);
  const rows = [];
  for (const m of sent) {
    const inRoles = await hiring().rolesFor(r.email, m.slug);
    rows.push({
      ...m,
      name: people.get(m.slug)?.name ?? "No longer available",
      headline: people.get(m.slug)?.headline ?? "",
      available: people.has(m.slug),
      inRoles,
      replied: inRoles.some((x) => ANSWERED.includes(x.stage)),
      quiet:
        !inRoles.some((x) => ANSWERED.includes(x.stage)) &&
        now.getTime() - new Date(m.createdAt).getTime() > FOLLOW_UP_DAYS * 86_400_000,
    });
  }
  return rows;
}

/** One-time move of the old shortlist into a role called "Shortlist", so nothing is lost. Does nothing once moved. */
export async function convertShortlist(r: RecruiterRecord, now = new Date()) {
  const list = await recruiters().shortlist(r.email);
  if (list.length === 0) return;
  // A fixed id per recruiter, so two requests arriving together can never make two "Shortlist" roles.
  const id = createHash("sha1").update(`shortlist:${r.email.toLowerCase()}`).digest("hex");
  const roleId = `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
  if (!(await hiring().getRole(r.email, roleId))) {
    try {
      await hiring().createRole(r.email, roleId, { title: "Shortlist", place: "", brief: "" }, now);
    } catch {
      // The other request got there first; carry on and add the people to its role.
    }
  }
  const role = { id: roleId };
  for (const e of list) {
    await hiring().addMember(r.email, role.id, e.slug, "saved", e.note, now);
    await recruiters().unsave(r.email, e.slug);
  }
}

/** How many of what a brief asks for a person shows: "3 of 4". Null when the brief has no filters to count. */
export function fitOf(brief: string, c: Candidate): { met: number; total: number } | null {
  const f = parsePlainQuery(brief);
  const total = f.keywords.length + (f.location ? 1 : 0) + (f.minYears !== null ? 1 : 0) + (f.openOnly ? 1 : 0);
  if (total === 0) return null;
  const m = searchCandidates([c], f)[0];
  if (!m) return { met: 0, total };
  return { met: Math.max(0, total - m.missing.length), total };
}

// ── Reminders ──────────────────────────────────────────────────────────────

/**
 * Emails people who have not started an assessment that is about to close. Safe to run as often as you like: each person
 * is claimed in the database before the email is sent, so none is reminded twice. Demo people are never emailed, and a
 * failed email is logged, never retried into a duplicate.
 */
export async function sendReminders(now = new Date()): Promise<number> {
  const due = await hiring().claimReminders(now);
  let sent = 0;
  for (const d of due) {
    if (isDemoSlug(d.slug)) continue;
    const owner = await users().getBySlug(d.slug);
    if (!owner) continue;
    const link = new URL("/dashboard/assessments", publicSiteUrl()).toString();
    const closes = formatWhen(d.closesAt);
    try {
      await sendEmail({
        to: owner.email,
        subject: `Reminder: ${d.title} closes soon`,
        text: `${d.recruiterName} at ${d.company} is waiting for you to take ${d.title}. It closes ${closes}.\n\nOpen it here:\n${link}\n\nYou choose whether to take it.`,
        html: `<p>${escape(d.recruiterName)} at ${escape(d.company)} is waiting for you to take <b>${escape(d.title)}</b>. It closes ${escape(closes)}.</p><p><a href="${link}">Open it on Dosinex</a>. You choose whether to take it.</p>`,
      });
      sent += 1;
    } catch (err) {
      console.error("[hiring] reminder email failed:", err instanceof Error ? err.message : err);
    }
  }
  return sent;
}

// ── The recruiter's Assessments hub ────────────────────────────────────────

export type HubStatus = "draft" | "open" | "closing" | "closed";

/** Every assessment across the recruiter's open roles, with where it stands and what is waiting for a mark. */
export async function assessmentHub(r: RecruiterRecord, now = new Date()) {
  const roles = (await hiring().listRoles(r.email)).filter((x) => !x.closedAt);
  const rows: {
    id: string;
    title: string;
    roleId: string;
    roleTitle: string;
    timeLimitMin: number;
    closesAt: string | null;
    status: HubStatus;
    sent: number;
    submitted: number;
    waiting: number;
  }[] = [];
  for (const role of roles) {
    for (const a of await hiring().listAssessments(r.email, role.id)) {
      const res = a.closesAt ? await results(r, a.id, now) : null;
      const closes = a.closesAt ? new Date(a.closesAt).getTime() : null;
      const status: HubStatus =
        closes === null
          ? "draft"
          : closes <= now.getTime()
            ? "closed"
            : closes - now.getTime() <= 2 * 86_400_000
              ? "closing"
              : "open";
      rows.push({
        id: a.id,
        title: a.title,
        roleId: role.id,
        roleTitle: role.title,
        timeLimitMin: a.timeLimitMin,
        closesAt: a.closesAt,
        status,
        sent: res?.rows.length ?? 0,
        submitted: res?.rows.filter((x) => x.status === "submitted").length ?? 0,
        waiting: res?.rows.reduce((n, x) => n + (x.score?.waiting ?? 0), 0) ?? 0,
      });
    }
  }
  const w = allowanceWindow(r, now);
  const used = await hiring().invitesSince(r.email, w.from);
  return { roles, rows, allowance: { used, limit: w.limit, resetsAt: w.resetsAt?.toISOString() ?? null } };
}

// ── Audit trail and recent activity ────────────────────────────────────────

export type AuditKind = "stage" | "mark" | "sent" | "submitted" | "message";
export type AuditEntry = {
  kind: AuditKind;
  at: string;
  who: "you" | "them";
  what: string;
  about: string;
  slug: string;
};

const STAGE_WORDS: Record<Stage, string> = {
  saved: "Saved",
  contacted: "Contacted",
  replied: "Replied",
  interviewing: "Interviewing",
  offer: "Offer",
  hired: "Hired",
  not_a_fit: "Not a fit",
};

/**
 * Everything that happened on the recruiter's account, newest first, built from append-only records (stage history,
 * marks, invitations, submissions and sent messages). Only their own records; nothing is editable.
 */
export async function auditFor(r: RecruiterRecord, limit = 500): Promise<AuditEntry[]> {
  const [rows, sent, people] = await Promise.all([
    hiring().activity(r.email, limit),
    leads().bySender(r.email, limit),
    peopleFor(r.isDemo),
  ]);
  const name = (slug: string) => people.get(slug)?.name ?? "Someone no longer listed";
  const out: AuditEntry[] = rows.map((x) => {
    const n = name(x.slug);
    if (x.kind === "stage")
      return {
        kind: x.kind,
        at: x.at,
        who: "you" as const,
        what: x.fromStage
          ? `Moved ${n} from ${STAGE_WORDS[x.fromStage]} to ${STAGE_WORDS[x.toStage!]}`
          : `Added ${n} to the role as ${STAGE_WORDS[x.toStage!]}`,
        about: x.about,
        slug: x.slug,
      };
    if (x.kind === "mark")
      return {
        kind: x.kind,
        at: x.at,
        who: "you" as const,
        what: `Confirmed a mark of ${x.points} for ${n}`,
        about: x.about,
        slug: x.slug,
      };
    if (x.kind === "sent")
      return {
        kind: x.kind,
        at: x.at,
        who: "you" as const,
        what: `Sent an assessment to ${n}`,
        about: x.about,
        slug: x.slug,
      };
    return {
      kind: x.kind,
      at: x.at,
      who: "them" as const,
      what: `${n} submitted their answers`,
      about: x.about,
      slug: x.slug,
    };
  });
  for (const m of sent)
    out.push({
      kind: "message",
      at: m.createdAt,
      who: "you",
      what: `Messaged ${name(m.slug)}`,
      about: "Message",
      slug: m.slug,
    });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// ── Notifications ──────────────────────────────────────────────────────────

export type Notice = {
  key: string;
  kind: "now" | "soon" | "info";
  group: "assessments" | "messages" | "people";
  title: string;
  sub: string;
  at: string;
  href: string;
  action: string;
  unread: boolean;
};

/**
 * What changed for the recruiter, newest first: what needs them (from Home's to-do), assessments closing soon,
 * submissions and replies. Built from records; only the read mark is stored.
 */
export async function noticesFor(r: RecruiterRecord, now = new Date()) {
  const [h, hub, audit, seen] = await Promise.all([
    homeFor(r, now),
    assessmentHub(r, now),
    auditFor(r, 60),
    recruiters().noticesSeenAt(r.email),
  ]);
  const unread = (at: string) => !seen || at > seen;
  const list: Notice[] = h.todo.map((t) => ({
    key: `todo-${t.key}`,
    kind: t.tag === "gone" ? "info" : "now",
    group: t.tag === "mark" ? "assessments" : t.tag === "gone" ? "people" : "messages",
    title: t.name,
    sub: t.text,
    at: t.at,
    href: t.href,
    action: t.action,
    unread: unread(t.at),
  }));
  for (const a of hub.rows.filter((x) => x.status === "closing"))
    list.push({
      key: `closing-${a.id}`,
      kind: "soon",
      group: "assessments",
      title: `${a.title} closes soon`,
      sub: `${a.roleTitle} · ${a.sent - a.submitted} of ${a.sent} have not submitted`,
      at: a.closesAt!,
      href: `/recruit/assessments/${a.id}/results`,
      action: "Results",
      unread: true,
    });
  for (const e of audit.filter((x) => x.kind === "submitted"))
    list.push({
      key: `sub-${e.at}-${e.slug}`,
      kind: "info",
      group: "assessments",
      title: e.what,
      sub: e.about,
      at: e.at,
      href: "/recruit/assessments?f=mark",
      action: "Open",
      unread: unread(e.at),
    });
  list.sort((a, b) => b.at.localeCompare(a.at));
  return { list, unread: list.filter((n) => n.unread).length };
}
