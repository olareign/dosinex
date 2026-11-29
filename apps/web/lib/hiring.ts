import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { after } from "next/server";
import { cache } from "react";
import {
  ALERT_AT,
  allowanceWindow,
  AnswerValue,
  attemptDeadline,
  autoMark,
  configOf,
  disagreements,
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
import { reminderEmail } from "@dosinex/shared";
import { sendEmail } from "./email";
import { publicSiteUrl } from "./env";
import { hiring, leads, recruiters, users } from "./store";
import type { AssessmentRecord, InviteRecord } from "./store/hiring";
import { codeMark, visibleTests, type CodeAnswer, type RunResult } from "@/content/code-task";
import { sceneText } from "@/content/design-scene";
import { mapText } from "@/content/system-design";
import { runCode } from "./assess-api";

/*
 * Roles, pipelines and assessments: the rules that need more than one store, AI or email. Server Actions call these
 * after checking who is signed in; every function here takes the signed-in recruiter's email or the candidate's own
 * page address and only touches rows that belong to it.
 */

// ── Shared within one request ──────────────────────────────────────────────

/*
 * The recruiter's layout (badges, notices) and the page under it ask for the same overview figures. Within one
 * request each is worked out once and shared (React `cache` scopes the store to the request; outside a request,
 * e.g. in tests, every call simply runs).
 */
const requestMemo = cache(() => new Map<string, Promise<unknown>>());
function memo<T>(key: string, run: () => Promise<T>): Promise<T> {
  const m = requestMemo();
  const hit = m.get(key) as Promise<T> | undefined;
  if (hit) return hit;
  const p = run();
  m.set(key, p);
  // A failure is not kept: the next ask tries again.
  p.catch(() => m.delete(key));
  return p;
}

// ── People ─────────────────────────────────────────────────────────────────

/** Everyone the recruiter may see, by page address. Someone who stops being findable drops out of this map. */
export function peopleFor(demo: boolean): Promise<Map<string, Candidate>> {
  return memo(`people:${demo}`, async () => new Map((await discoverableCandidates(demo)).map((c) => [c.slug, c])));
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
  const items = await hiring().items(a.id);
  if (items.length === 0) return { ok: false, error: "Add at least one question before sending." };
  // A design critique needs the screen to critique; without it the question cannot be answered.
  for (const [k, it] of items.entries()) {
    if (it.kind !== "design" || configOf("design", it.config).mode !== "critique") continue;
    if (!(await hiring().filesForItem(it.id, null)).some((f) => f.mime.startsWith("image/")))
      return {
        ok: false,
        error: `Question ${k + 1} asks them to critique a screen. Attach the screen (PNG or JPEG) first.`,
      };
  }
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
  const code: Item[] = [];
  for (const it of items) {
    if (it.kind === "code") {
      code.push(it);
      continue;
    }
    const pts = autoMark(it, answers.get(it.id) ?? null);
    if (pts !== null) await hiring().addMark(inviteId, it.id, { points: pts, source: "auto" }, now);
  }
  await hiring().logEvent(inviteId, auto ? "auto_submitted" : "submitted", "", now);
  // Running code can take a while (Python starts slowly); it never holds up the submit. The answers are locked
  // already, and the marks arrive a moment later.
  const grade = async () => {
    for (const it of code) await gradeCode(inv, it, answers.get(it.id) ?? null, now);
    await maybeAwardBadge(inviteId, now);
  };
  if (code.length) await later(grade);
  else await maybeAwardBadge(inviteId, now);
  return true;
}

/**
 * Runs `job` after the response has been sent when there is a request (Next's `after`), so the person is never kept
 * waiting; outside a request (tests, scripts) it simply runs now. A failure is logged, never thrown at the person.
 */
async function later(job: () => Promise<void>): Promise<void> {
  const safe = () =>
    job().catch((err) => console.error("[hiring] background step failed:", err instanceof Error ? err.message : err));
  try {
    after(safe);
  } catch {
    await safe();
  }
}

// ── Coding tasks ───────────────────────────────────────────────────────────

/** The last full run of each coding answer, kept with the automatic mark so the recruiter sees why. */
const RUN_NOTE = "Tests run when submitted";

/**
 * Runs every test (hidden ones too) on the API and records the automatic mark. An empty answer is 0 without a run.
 * When the runner cannot be reached the question is left for the recruiter, who can run the tests again from the
 * review page; the submit itself never fails because of it.
 */
async function gradeCode(
  inv: InviteRecord,
  it: Item,
  answer: AnswerValue | null,
  now: Date,
): Promise<RunResult | null> {
  const cfg = configOf("code", it.config);
  const a = answer && "code" in answer ? (answer as CodeAnswer) : null;
  if (!a || !a.code.trim()) {
    await hiring().addMark(inv.id, it.id, { points: 0, source: "auto", comment: "No code was submitted" }, now);
    return null;
  }
  const run = await runCode(inv.recruiterEmail, inv.id, {
    lang: a.lang,
    code: a.code,
    fn: cfg.fn,
    tests: cfg.tests.map((t) => ({ name: t.name, args: t.args, expected: t.expected, hidden: t.hidden })),
    timeoutMs: cfg.timeoutMs,
  }).catch(() => null);
  if (!run || (run.error && run.results.length === 0 && /not answering|many times/.test(run.error))) return null;
  const pts = codeMark(it.points, cfg.tests, run.results);
  const passed = run.results.filter((r) => r.pass).length;
  await hiring().addMark(
    inv.id,
    it.id,
    {
      points: pts,
      source: "auto",
      comment: `${RUN_NOTE}: ${passed} of ${cfg.tests.length} passed${run.error ? ` (${run.error.slice(0, 120)})` : ""}`,
      quote: JSON.stringify(
        run.results.map((r) => ({ n: r.name, p: r.pass, e: r.error.slice(0, 200), g: r.got.slice(0, 200) })),
      ).slice(0, 4000),
    },
    now,
  );
  return run;
}

/** The person's own "Run tests": visible tests only, on their saved code. */
export async function runVisibleTests(slug: string, inviteId: string, itemId: string, raw: unknown, now = new Date()) {
  const inv = await myInvite(slug, inviteId, now);
  if (!inv || !writable(inv, now))
    return { ok: false as const, error: "Time is up. Your saved answers were submitted." };
  const it = (await hiring().items(inv.assessmentId)).find((i) => i.id === itemId && i.kind === "code");
  const v = AnswerValue.safeParse(raw);
  if (!it || !v.success || !("code" in v.data)) return { ok: false as const, error: "That code could not be run." };
  const cfg = configOf("code", it.config);
  if (!cfg.langs.includes(v.data.lang))
    return { ok: false as const, error: "That language is not allowed for this task." };
  const tests = visibleTests(cfg);
  if (!tests.length)
    return { ok: false as const, error: "This task has no practice tests. Your code is checked when you submit." };
  await hiring().saveAnswer(inviteId, itemId, v.data, now);
  const run = await runCode(inv.recruiterEmail, inviteId, {
    lang: v.data.lang,
    code: v.data.code,
    fn: cfg.fn,
    tests: tests.map((t) => ({ name: t.name, args: t.args, expected: t.expected, hidden: false })),
    timeoutMs: cfg.timeoutMs,
  });
  return { ok: true as const, run, expected: Object.fromEntries(tests.map((t) => [t.name, t.expected])) };
}

/** The recruiter (or a reviewer) runs every test again on a submitted answer, e.g. after the runner was down. */
export async function rerunCode(r: RecruiterRecord, inviteId: string, itemId: string, now = new Date()) {
  const acc = await hiring().inviteAccess(r.email, inviteId);
  if (!acc || acc.invite.status !== "submitted") return { ok: false as const, error: "That answer was not found." };
  const it = (await hiring().items(acc.invite.assessmentId)).find((i) => i.id === itemId && i.kind === "code");
  if (!it) return { ok: false as const, error: "That question was not found." };
  const answers = await hiring().answers(inviteId);
  const run = await gradeCode(acc.invite, it, answers.get(it.id) ?? null, now);
  if (!run && answers.get(it.id))
    return { ok: false as const, error: "The code runner is not answering right now. Try again in a moment." };
  return { ok: true as const };
}

// ── Skill badges ───────────────────────────────────────────────────────────

/**
 * Gives the "Skill checked" badge when an assessment that names a skill is fully marked and the score reaches the
 * pass mark (60% when none is set). Hidden until the person chooses to show it. Runs after every mark; awards once.
 */
export async function maybeAwardBadge(inviteId: string, now = new Date()): Promise<boolean> {
  const inv = await hiring().inviteUnscoped(inviteId);
  if (!inv || inv.status !== "submitted") return false;
  const acc = await hiring().access(inv.recruiterEmail, inv.assessmentId);
  const a = acc?.assessment;
  if (!a || !a.badgeSkill) return false;
  const [items, marks] = await Promise.all([hiring().items(a.id), hiring().marks(inviteId)]);
  const s = score(items, marks, a.recruiterEmail);
  if (!s.complete || s.max === 0) return false;
  const pass = a.passMark ?? Math.ceil(s.max * 0.6);
  if (s.confirmed < pass) return false;
  const rc = await recruiters().get(a.recruiterEmail);
  return hiring().awardBadge({
    inviteId,
    slug: inv.slug,
    skill: a.badgeSkill,
    company: rc?.company ?? "",
    scorePct: Math.round((s.confirmed / s.max) * 100),
    earnedAt: now.toISOString(),
  });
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
  const acc = await hiring().access(r.email, assessmentId);
  if (!acc) return null;
  const a = acc.assessment;
  let invites = await hiring().invitesOf(a.id);
  await settleExpired(a, invites, now);
  invites = await hiring().invitesOf(a.id);
  const [items, people] = await Promise.all([hiring().items(a.id), peopleFor(r.isDemo)]);
  const [marksBy, eventsBy] = await Promise.all([
    hiring().marksOfMany(invites.map((i) => i.id)),
    Promise.all(invites.map((i) => hiring().events(i.id))),
  ]);
  const rows: (ResultRow & { differ: number })[] = invites.map((inv, k) => {
    const status = effectiveStatus(inv, a, now);
    const marks = marksBy.get(inv.id) ?? [];
    const events = eventsBy[k]!;
    return {
      invite: inv,
      status,
      person: people.get(inv.slug) ?? null,
      score: status === "submitted" ? score(items, marks, a.recruiterEmail) : null,
      minutes:
        inv.startedAt && (inv.submittedAt || status === "in_progress")
          ? Math.round(
              ((inv.submittedAt ? new Date(inv.submittedAt) : now).getTime() - new Date(inv.startedAt).getTime()) /
                60_000,
            )
          : null,
      foul: events.filter((e) => FOUL_KINDS.includes(e.kind)).length,
      differ: disagreements(items, marks, a.recruiterEmail).size,
    };
  });
  return { assessment: a, items, rows, as: acc.as };
}

export async function reviewData(r: RecruiterRecord, inviteId: string, now = new Date()) {
  const acc = await hiring().inviteAccess(r.email, inviteId);
  if (!acc) return null;
  const inv = acc.invite;
  const a = (await hiring().access(r.email, inv.assessmentId))?.assessment;
  if (!a) return null;
  if (inv.status === "in_progress" && effectiveStatus(inv, a, now) === "submitted")
    await finishAttempt(inv.id, true, now);
  const fresh = (await hiring().inviteUnscoped(inviteId))!;
  const [items, answers, marks, events, people, pins, media, reviewers] = await Promise.all([
    hiring().items(a.id),
    hiring().answers(inviteId),
    hiring().marks(inviteId),
    hiring().events(inviteId),
    peopleFor(r.isDemo),
    hiring().pins(inviteId),
    hiring().media(inviteId),
    hiring().reviewers(a.id),
  ]);
  const files = new Map<string, { id: string; name: string; size: number; mime: string }[]>();
  for (const it of items) {
    if (it.kind === "file" || it.kind === "review") files.set(it.id, await hiring().filesForItem(it.id, inviteId));
    if (it.kind === "design" && configOf("design", it.config).mode === "critique")
      files.set(it.id, await hiring().filesForItem(it.id, null));
  }
  return {
    invite: fresh,
    assessment: a,
    as: acc.as,
    items,
    answers,
    marks,
    events,
    person: people.get(inv.slug) ?? null,
    files,
    pins,
    media,
    reviewers,
    differ: disagreements(items, marks, a.recruiterEmail),
    score: score(items, marks, a.recruiterEmail),
  };
}

const answerText = (it: Item, v: AnswerValue | undefined): string => {
  if (!v) return "";
  if ("text" in v) return v.text;
  if ("choice" in v) return v.choice.map((i) => it.options[i] ?? "").join("; ");
  if ("truth" in v) return v.truth ? "True" : "False";
  if ("number" in v) return v.number === null ? "" : String(v.number);
  if ("code" in v) return `Language: ${v.lang}\n\n${v.code}`;
  if ("files" in v) return `HTML:\n${v.files.html}\n\nCSS:\n${v.files.css}\n\nJavaScript:\n${v.files.js}`;
  if ("scene" in v) return sceneText(v.scene);
  if ("pins" in v) return v.pins.map((p, i) => `${i + 1}. ${p.note}`).join("\n");
  if ("map" in v) return mapText(v.map);
  if ("mediaId" in v) return v.transcript ? `Transcript of the recording:\n${v.transcript}` : "";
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
  if (it.kind === "recording" && !answerText(it, data.answers.get(it.id)))
    return { ok: false as const, error: "There is no transcript to read. Watch the recording and mark it yourself." };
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
  const acc = await hiring().inviteAccess(r.email, inviteId);
  if (!acc || acc.invite.status !== "submitted")
    return { ok: false as const, error: "Marks can be given once the answers are submitted." };
  const it = (await hiring().items(acc.invite.assessmentId)).find((i) => i.id === itemId);
  if (!it) return { ok: false as const, error: "That question was not found." };
  if (!(points >= 0 && points <= it.points))
    return { ok: false as const, error: `Give a mark from 0 to ${it.points}.` };
  await hiring().addMark(
    inviteId,
    itemId,
    { points, source: "recruiter", comment, ...(acc.as === "reviewer" ? { by: r.email } : {}) },
    now,
  );
  await maybeAwardBadge(inviteId, now);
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
  // A recording must be one this person uploaded for this question, never someone else's.
  if ("mediaId" in v.data && v.data.mediaId) {
    const m = await hiring().mediaMeta(v.data.mediaId);
    if (!m || m.inviteId !== inviteId || m.itemId !== itemId || m.kind !== "recording")
      return { ok: false as const, error: "That recording could not be found. Record it again." };
  }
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
    case "code":
      return "code" in v && configOf("code", it.config).langs.includes(v.lang);
    case "frontend":
      return "files" in v;
    case "design":
      return configOf("design", it.config).mode === "studio"
        ? "scene" in v && v.scene.frames.length <= configOf("design", it.config).maxFrames
        : "pins" in v;
    case "system":
      return "map" in v;
    case "recording":
      return "mediaId" in v;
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
export function homeFor(r: RecruiterRecord, now = new Date()) {
  return memo(`home:${r.email}`, () => buildHome(r, now));
}

async function buildHome(r: RecruiterRecord, now: Date) {
  const [roles, people, scored] = await Promise.all([
    hiring().listRoles(r.email),
    peopleFor(r.isDemo),
    scoresFor(r, now),
  ]);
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
    for (const a of scored.assessments.filter((x) => x.roleId === role.id && x.closesAt).slice(0, 3)) {
      const res = { rows: scored.by.get(a.id) ?? [] };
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
    try {
      await sendEmail({ to: owner.email, ...reminderEmail(d, link) });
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
type Scored = { invite: InviteRecord; status: InviteStatus; score: Score | null };

/**
 * Every sent assessment of this recruiter with each person's status and score, in five queries whatever the
 * number of assessments or people. Attempts whose time ran out are finished first, as everywhere else.
 */
function scoresFor(
  r: RecruiterRecord,
  now: Date,
): Promise<{ assessments: AssessmentRecord[]; by: Map<string, Scored[]> }> {
  return memo(`scores:${r.email}`, async () => {
    const assessments = await hiring().assessmentsOf(r.email);
    const sent = assessments.filter((a) => a.closesAt);
    const ids = sent.map((a) => a.id);
    const byId = new Map(sent.map((a) => [a.id, a]));
    let invites = await hiring().invitesOfMany(ids);
    const expired = invites.filter(
      (i) => i.status === "in_progress" && effectiveStatus(i, byId.get(i.assessmentId)!, now) === "submitted",
    );
    if (expired.length) {
      for (const i of expired) await finishAttempt(i.id, true, now);
      invites = await hiring().invitesOfMany(ids);
    }
    const [items, marks] = await Promise.all([
      hiring().itemsOfMany(ids),
      hiring().marksOfMany(invites.map((i) => i.id)),
    ]);
    const by = new Map<string, Scored[]>(ids.map((id) => [id, []]));
    for (const inv of invites) {
      const a = byId.get(inv.assessmentId)!;
      const status = effectiveStatus(inv, a, now);
      by.get(a.id)!.push({
        invite: inv,
        status,
        score: status === "submitted" ? score(items.get(a.id) ?? [], marks.get(inv.id) ?? [], a.recruiterEmail) : null,
      });
    }
    return { assessments, by };
  });
}

export function assessmentHub(r: RecruiterRecord, now = new Date()) {
  return memo(`hub:${r.email}`, () => buildHub(r, now));
}

async function buildHub(r: RecruiterRecord, now: Date) {
  const [allRoles, scored] = await Promise.all([hiring().listRoles(r.email), scoresFor(r, now)]);
  const roles = allRoles.filter((x) => !x.closedAt);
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
    for (const a of scored.assessments.filter((x) => x.roleId === role.id)) {
      const res = a.closesAt ? { rows: scored.by.get(a.id) ?? [] } : null;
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
export function auditFor(r: RecruiterRecord, limit = 500): Promise<AuditEntry[]> {
  return memo(`audit:${r.email}:${limit}`, () => buildAudit(r, limit));
}

async function buildAudit(r: RecruiterRecord, limit: number): Promise<AuditEntry[]> {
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
export function noticesFor(r: RecruiterRecord, now = new Date()) {
  return memo(`notices:${r.email}`, () => buildNotices(r, now));
}

async function buildNotices(r: RecruiterRecord, now: Date) {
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
