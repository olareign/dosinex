import "server-only";
import type {
  AnswerKey,
  AnswerValue,
  EventKind,
  GuideLine,
  Item,
  ItemInput,
  Mark,
  MarkSource,
  RoleInput,
  Stage,
  StoredStatus,
} from "../../content/assessments";
import { claimReminders } from "@dosinex/shared";
import { iso, type Db } from "../db/types";

/*
 * Roles, pipelines and assessments in Postgres. Every function that reads or writes a recruiter's data takes the
 * recruiter's email and filters by it, so another account's id simply finds nothing (the caller answers 404).
 * A candidate's side is reached by invite id plus their page address, checked the same way.
 */

export type RoleRecord = {
  id: string;
  recruiterEmail: string;
  title: string;
  place: string;
  brief: string;
  createdAt: string;
  closedAt?: string;
};
export type MemberRecord = {
  roleId: string;
  slug: string;
  stage: Stage;
  note: string;
  addedAt: string;
  stageAt: string;
};
export type RoleSummary = RoleRecord & { counts: Partial<Record<Stage, number>>; members: number };

export type AssessmentRecord = {
  id: string;
  roleId: string;
  recruiterEmail: string;
  title: string;
  instructions: string;
  timeLimitMin: number;
  passMark: number | null;
  onePerScreen: boolean;
  inviteMessage: string;
  /** Hours before it closes to remind people who have not started; 0 means no reminder. */
  reminderHours: number;
  opensAt: string | null;
  closesAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Strict checks the person agrees to before starting. */
  strict: StrictChecks;
  /** The skill a passing result lets the person show on their page; "" for none. */
  badgeSkill: string;
};

export type StrictChecks = { camera?: boolean; screen?: boolean };

export type MediaKind = "recording" | "camera" | "screen";
export type MediaMeta = {
  id: string;
  inviteId: string;
  itemId: string | null;
  kind: MediaKind;
  mime: string;
  size: number;
  seconds: number;
  transcript: string;
  transcriptSource: string;
  flags: string[];
  createdAt: string;
};
export type PinRecord = { id: string; itemId: string; author: string; x: number; y: number; note: string; at: string };
export type BadgeRecord = {
  inviteId: string;
  slug: string;
  skill: string;
  company: string;
  scorePct: number;
  shown: boolean;
  earnedAt: string;
};
export type PracticeRecord = { id: string; templateId: string; score: number; max: number; at: string };

export type InviteRecord = {
  id: string;
  assessmentId: string;
  recruiterEmail: string;
  slug: string;
  status: StoredStatus;
  sentAt: string;
  respondedAt: string | null;
  startedAt: string | null;
  submittedAt: string | null;
  extraMinutes: number;
  extraReason: string;
  alertedAt: string | null;
  rating: number | null;
  ratingNote: string;
  candidateNote: string;
};

export type EventRecord = { kind: EventKind; detail: string; at: string };
export type FileMeta = {
  id: string;
  itemId: string;
  inviteId: string | null;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
};

const isoOrNull = (v: unknown): string | null => (v ? iso(v) : null);

type RoleRow = {
  id: string;
  recruiter_email: string;
  title: string;
  place: string;
  brief: string;
  created_at: unknown;
  closed_at: unknown;
};
const toRole = (r: RoleRow): RoleRecord => ({
  id: r.id,
  recruiterEmail: r.recruiter_email,
  title: r.title,
  place: r.place,
  brief: r.brief,
  createdAt: iso(r.created_at),
  ...(r.closed_at ? { closedAt: iso(r.closed_at) } : {}),
});

type AssessmentRow = {
  id: string;
  role_id: string;
  recruiter_email: string;
  title: string;
  instructions: string;
  time_limit_min: number;
  pass_mark: number | null;
  one_per_screen: boolean;
  invite_message: string;
  reminder_hours: number;
  opens_at: unknown;
  closes_at: unknown;
  created_at: unknown;
  updated_at: unknown;
  strict?: unknown;
  badge_skill?: string;
};
const toAssessment = (r: AssessmentRow): AssessmentRecord => ({
  id: r.id,
  roleId: r.role_id,
  recruiterEmail: r.recruiter_email,
  title: r.title,
  instructions: r.instructions,
  timeLimitMin: r.time_limit_min,
  passMark: r.pass_mark,
  onePerScreen: r.one_per_screen,
  inviteMessage: r.invite_message,
  reminderHours: r.reminder_hours,
  opensAt: isoOrNull(r.opens_at),
  closesAt: isoOrNull(r.closes_at),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
  strict: (json<StrictChecks | null>(r.strict ?? "{}") ?? {}) as StrictChecks,
  badgeSkill: r.badge_skill ?? "",
});

type ItemRow = {
  id: string;
  position: number;
  section: string;
  kind: Item["kind"];
  prompt: string;
  options: unknown;
  answer_key: unknown;
  guide: unknown;
  points: number;
  config: unknown;
};
const json = <T>(v: unknown): T => (typeof v === "string" ? (JSON.parse(v) as T) : (v as T));
const toItem = (r: ItemRow): Item => ({
  id: r.id,
  position: r.position,
  section: r.section,
  kind: r.kind,
  prompt: r.prompt,
  options: json<string[]>(r.options) ?? [],
  answerKey: (json<AnswerKey | null>(r.answer_key) ?? null) as AnswerKey | null,
  guide: json<GuideLine[]>(r.guide) ?? [],
  points: r.points,
  config: json<Record<string, unknown>>(r.config) ?? {},
});

type InviteRow = {
  id: string;
  assessment_id: string;
  recruiter_email: string;
  slug: string;
  status: StoredStatus;
  sent_at: unknown;
  responded_at: unknown;
  started_at: unknown;
  submitted_at: unknown;
  extra_minutes: number;
  extra_reason: string;
  alerted_at: unknown;
  rating: number | null;
  rating_note: string;
  candidate_note: string;
};
const toInvite = (r: InviteRow): InviteRecord => ({
  id: r.id,
  assessmentId: r.assessment_id,
  recruiterEmail: r.recruiter_email,
  slug: r.slug,
  status: r.status,
  sentAt: iso(r.sent_at),
  respondedAt: isoOrNull(r.responded_at),
  startedAt: isoOrNull(r.started_at),
  submittedAt: isoOrNull(r.submitted_at),
  extraMinutes: r.extra_minutes,
  extraReason: r.extra_reason,
  alertedAt: isoOrNull(r.alerted_at),
  rating: r.rating,
  ratingNote: r.rating_note,
  candidateNote: r.candidate_note,
});

const INVITE_COLS =
  "i.id, i.assessment_id, i.recruiter_email, i.slug, i.status, i.sent_at, i.responded_at, i.started_at, i.submitted_at, i.extra_minutes, i.extra_reason, i.alerted_at, i.rating, i.rating_note, i.candidate_note";
const ASSESSMENT_COLS =
  "a.id, a.role_id, a.recruiter_email, a.title, a.instructions, a.time_limit_min, a.pass_mark, a.one_per_screen, a.invite_message, a.reminder_hours, a.opens_at, a.closes_at, a.created_at, a.updated_at, a.strict, a.badge_skill";

export type ActivityRow = {
  kind: "stage" | "mark" | "sent" | "submitted";
  at: string;
  slug: string;
  about: string;
  fromStage: Stage | null;
  toStage: Stage | null;
  points: number | null;
};

export type ScheduleResult = { ok: true; sent: number } | { ok: false; reason: "ALLOWANCE"; left: number };

export interface HiringStore {
  // Roles and pipeline
  createRole(email: string, id: string, input: RoleInput, now: Date): Promise<RoleRecord>;
  listRoles(email: string): Promise<RoleSummary[]>;
  getRole(email: string, id: string): Promise<RoleRecord | null>;
  updateRole(email: string, id: string, input: RoleInput): Promise<boolean>;
  members(email: string, roleId: string): Promise<MemberRecord[]>;
  rolesFor(email: string, slug: string): Promise<{ roleId: string; title: string; stage: Stage }[]>;
  /** Adds a person, or leaves them where they are when already in the role. False when the role is not theirs. */
  addMember(
    email: string,
    roleId: string,
    slug: string,
    stage: Stage,
    note: string,
    now: Date,
  ): Promise<"added" | "exists" | false>;
  /** Moves a person and records the move. False when the role or person is not found. */
  moveMember(email: string, roleId: string, slug: string, stage: Stage, now: Date): Promise<boolean>;
  noteMember(email: string, roleId: string, slug: string, note: string): Promise<boolean>;
  removeMember(email: string, roleId: string, slug: string): Promise<boolean>;

  // Assessments
  createAssessment(
    email: string,
    roleId: string,
    a: {
      id: string;
      title: string;
      instructions: string;
      timeLimitMin: number;
      passMark: number | null;
      onePerScreen: boolean;
    },
    now: Date,
  ): Promise<AssessmentRecord | null>;
  updateAssessment(
    email: string,
    id: string,
    a: { title: string; instructions: string; timeLimitMin: number; passMark: number | null; onePerScreen: boolean },
    now: Date,
  ): Promise<boolean>;
  listAssessments(email: string, roleId: string): Promise<AssessmentRecord[]>;
  getAssessment(email: string, id: string): Promise<AssessmentRecord | null>;
  items(assessmentId: string): Promise<Item[]>;
  /** Replaces one item (insert when new). Refused once anyone has started. */
  putItem(
    email: string,
    assessmentId: string,
    item: ItemInput & { id: string; position: number },
  ): Promise<"ok" | "locked" | false>;
  deleteItem(email: string, assessmentId: string, itemId: string): Promise<"ok" | "locked" | false>;
  moveItem(email: string, assessmentId: string, itemId: string, direction: -1 | 1): Promise<boolean>;
  /** True when someone has started, so the questions can no longer change. */
  locked(assessmentId: string): Promise<boolean>;

  /** Invites sent by this recruiter since a time (the monthly allowance). */
  invitesSince(email: string, since: Date): Promise<number>;
  /**
   * Sets the window and sends invitations in one transaction, under a per-recruiter lock, so two sends at once can
   * never pass the allowance. People already invited are skipped.
   */
  schedule(
    email: string,
    assessmentId: string,
    args: {
      opensAt: string;
      closesAt: string;
      message?: string;
      reminderHours?: number;
      slugs: string[];
      ids: string[];
      since: Date;
      limit: number;
      now: Date;
    },
  ): Promise<ScheduleResult>;
  /**
   * People due a reminder: invited or accepted, not started, in a window that closes within the assessment's reminder
   * hours. Each is claimed (reminded_at set) before it is returned, so two workers or a retry never remind twice.
   */
  claimReminders(
    now: Date,
  ): Promise<
    { inviteId: string; slug: string; title: string; closesAt: string; recruiterName: string; company: string }[]
  >;
  invites(email: string, assessmentId: string): Promise<InviteRecord[]>;
  /**
   * The recruiter's own record of what happened, newest first, read from the append-only tables: stage moves,
   * confirmed marks, invitations sent and answers submitted. Nothing here is editable.
   */
  activity(email: string, limit: number): Promise<ActivityRow[]>;
  invite(email: string, inviteId: string): Promise<InviteRecord | null>;
  /** For internal steps that already checked who is asking (finishing an attempt). Never call with unchecked input. */
  inviteUnscoped(inviteId: string): Promise<InviteRecord | null>;
  extendInvite(email: string, inviteId: string, extraMinutes: number, reason: string): Promise<boolean>;

  // The candidate's side (by page address)
  invitesForSlug(
    slug: string,
  ): Promise<(InviteRecord & { assessment: AssessmentRecord; roleTitle: string; company: string; sender: string })[]>;
  inviteForSlug(
    slug: string,
    inviteId: string,
  ): Promise<
    (InviteRecord & { assessment: AssessmentRecord; roleTitle: string; company: string; sender: string }) | null
  >;
  respond(slug: string, inviteId: string, accept: boolean, now: Date): Promise<boolean>;
  start(slug: string, inviteId: string, now: Date): Promise<boolean>;
  saveAnswer(inviteId: string, itemId: string, value: AnswerValue, now: Date): Promise<void>;
  answers(inviteId: string): Promise<Map<string, AnswerValue>>;
  /** Locks the attempt. False when it was already submitted (a second submit changes nothing). */
  submit(inviteId: string, now: Date): Promise<boolean>;
  logEvent(inviteId: string, kind: EventKind, detail: string, now: Date): Promise<void>;
  events(inviteId: string): Promise<EventRecord[]>;
  markAlerted(inviteId: string, now: Date): Promise<boolean>;
  rate(slug: string, inviteId: string, rating: number, note: string): Promise<boolean>;
  noteFromCandidate(slug: string, inviteId: string, note: string): Promise<boolean>;

  // Marks
  addMark(
    inviteId: string,
    itemId: string,
    m: { points: number; source: MarkSource; comment?: string; quote?: string; confidence?: string; by?: string },
    now: Date,
  ): Promise<void>;
  marks(inviteId: string): Promise<Mark[]>;

  // Files
  putFile(
    f: { id: string; itemId: string; inviteId: string | null; name: string; mime: string; bytes: Uint8Array },
    now: Date,
  ): Promise<void>;
  fileMeta(id: string): Promise<FileMeta | null>;
  fileBytes(id: string): Promise<Uint8Array | null>;
  filesForItem(itemId: string, inviteId: string | null): Promise<FileMeta[]>;
  /** Which assessment and recruiter an item belongs to (for checking who may see its files). */
  itemContext(itemId: string): Promise<{ assessmentId: string; recruiterEmail: string; kind: Item["kind"] } | null>;

  // Strict checks and the skill badge (refused once anyone has started)
  setStrict(
    email: string,
    id: string,
    strict: StrictChecks,
    badgeSkill: string,
    now: Date,
  ): Promise<"ok" | "locked" | false>;

  // Several reviewers
  /** Adds another recruiter as a reviewer. Only the owner may; the reviewer must have a recruiter account. */
  addReviewer(
    owner: string,
    assessmentId: string,
    reviewer: string,
    now: Date,
  ): Promise<"added" | "exists" | "no-account" | "self" | false>;
  removeReviewer(owner: string, assessmentId: string, reviewer: string): Promise<boolean>;
  reviewers(assessmentId: string): Promise<{ email: string; name: string; addedAt: string }[]>;
  /** Assessments other recruiters asked this person to review, newest first. */
  sharedWith(email: string): Promise<(AssessmentRecord & { roleTitle: string; ownerName: string })[]>;
  /** The assessment when this person owns it or reviews it; who they are to it. Anyone else gets null. */
  access(
    email: string,
    assessmentId: string,
  ): Promise<{ assessment: AssessmentRecord; as: "owner" | "reviewer" } | null>;
  /** An invite when this person owns or reviews its assessment. */
  inviteAccess(email: string, inviteId: string): Promise<{ invite: InviteRecord; as: "owner" | "reviewer" } | null>;
  /** All invites of an assessment, for someone access() already let in. */
  invitesOf(assessmentId: string): Promise<InviteRecord[]>;

  // Pins on design answers (append-only)
  addPin(
    inviteId: string,
    itemId: string,
    author: string,
    x: number,
    y: number,
    note: string,
    id: string,
    now: Date,
  ): Promise<void>;
  pins(inviteId: string): Promise<PinRecord[]>;

  // Media (recordings and strict-check snapshots). Uploads go to the API; the web app reads metadata and seeds demos.
  putMedia(
    m: {
      id: string;
      inviteId: string;
      itemId: string | null;
      kind: MediaKind;
      mime: string;
      seconds: number;
      bytes: Uint8Array;
      transcript: string;
      transcriptSource: string;
      flags?: string[];
    },
    now: Date,
  ): Promise<void>;
  media(inviteId: string): Promise<MediaMeta[]>;
  mediaMeta(id: string): Promise<MediaMeta | null>;

  // Batched reads for overviews (the hub, Home, notices): a few queries instead of a few per person.
  assessmentsOf(email: string): Promise<AssessmentRecord[]>;
  itemsOfMany(assessmentIds: string[]): Promise<Map<string, Item[]>>;
  invitesOfMany(assessmentIds: string[]): Promise<InviteRecord[]>;
  marksOfMany(inviteIds: string[]): Promise<Map<string, Mark[]>>;

  // Badges and practice
  /** Records a "Skill checked" badge once per invite; a second call changes nothing. */
  awardBadge(b: Omit<BadgeRecord, "shown">): Promise<boolean>;
  badges(slug: string, onlyShown: boolean): Promise<BadgeRecord[]>;
  showBadge(slug: string, inviteId: string, shown: boolean): Promise<boolean>;
  addPractice(slug: string, p: PracticeRecord): Promise<void>;
  practice(slug: string, limit: number): Promise<PracticeRecord[]>;
}

type MediaRow = {
  id: string;
  invite_id: string;
  item_id: string | null;
  kind: MediaKind;
  mime: string;
  size: number;
  seconds: number;
  transcript: string;
  transcript_source: string;
  flags: unknown;
  created_at: unknown;
};
const MEDIA_COLS =
  "id, invite_id, item_id, kind, mime, size, seconds, transcript, transcript_source, flags, created_at";
const toMedia = (r: MediaRow): MediaMeta => ({
  id: r.id,
  inviteId: r.invite_id,
  itemId: r.item_id,
  kind: r.kind,
  mime: r.mime,
  size: r.size,
  seconds: r.seconds,
  transcript: r.transcript,
  transcriptSource: r.transcript_source,
  flags: (json<string[]>(r.flags) ?? []).filter((x) => typeof x === "string"),
  createdAt: iso(r.created_at),
});
type BadgeRow = {
  invite_id: string;
  slug: string;
  skill: string;
  company: string;
  score_pct: number;
  shown: boolean;
  earned_at: unknown;
};
const toBadge = (r: BadgeRow): BadgeRecord => ({
  inviteId: r.invite_id,
  slug: r.slug,
  skill: r.skill,
  company: r.company,
  scorePct: r.score_pct,
  shown: r.shown,
  earnedAt: iso(r.earned_at),
});

const toB64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

export function hiringStore(db: () => Db): HiringStore {
  const ownsRole = async (email: string, roleId: string) =>
    (await db().query<{ id: string }>("select id from roles where id = $1 and recruiter_email = $2", [roleId, email]))
      .length > 0;
  const ownsAssessment = async (email: string, id: string) =>
    (await db().query<{ id: string }>("select id from assessments where id = $1 and recruiter_email = $2", [id, email]))
      .length > 0;
  const isLocked = async (assessmentId: string) =>
    (
      await db().query<{ n: number }>(
        "select count(*)::int as n from assessment_invites where assessment_id = $1 and started_at is not null",
        [assessmentId],
      )
    )[0]!.n > 0;

  const candidateSide = async (where: string, params: unknown[]) => {
    const rows = await db().query<
      InviteRow &
        AssessmentRow & { a_id: string; a_created_at: unknown; role_title: string; company: string; sender: string }
    >(
      `select ${INVITE_COLS}, a.id as a_id, a.role_id, a.title, a.instructions, a.time_limit_min, a.pass_mark, a.one_per_screen,
              a.invite_message, a.reminder_hours, a.opens_at, a.closes_at, a.created_at as a_created_at, a.updated_at, a.strict, a.badge_skill, r.title as role_title, rc.company, rc.name as sender
         from assessment_invites i
         join assessments a on a.id = i.assessment_id
         join roles r on r.id = a.role_id
         join recruiters rc on rc.email = a.recruiter_email
        where ${where}
        order by i.sent_at desc`,
      params,
    );
    return rows.map((r) => ({
      ...toInvite(r),
      assessment: toAssessment({ ...r, id: r.a_id, created_at: r.a_created_at, recruiter_email: r.recruiter_email }),
      roleTitle: r.role_title,
      company: r.company,
      sender: r.sender,
    }));
  };

  return {
    async createRole(email, id, input, now) {
      await db().query(
        "insert into roles (id, recruiter_email, title, place, brief, created_at) values ($1, $2, $3, $4, $5, $6)",
        [id, email, input.title, input.place, input.brief, now.toISOString()],
      );
      return {
        id,
        recruiterEmail: email,
        title: input.title,
        place: input.place,
        brief: input.brief,
        createdAt: now.toISOString(),
      };
    },
    async listRoles(email) {
      const roles = await db().query<RoleRow>(
        "select id, recruiter_email, title, place, brief, created_at, closed_at from roles where recruiter_email = $1 order by created_at desc",
        [email],
      );
      const counts = await db().query<{ role_id: string; stage: Stage; n: number }>(
        `select m.role_id, m.stage, count(*)::int as n from role_members m join roles r on r.id = m.role_id
          where r.recruiter_email = $1 group by m.role_id, m.stage`,
        [email],
      );
      return roles.map((r) => {
        const mine = counts.filter((c) => c.role_id === r.id);
        return {
          ...toRole(r),
          counts: Object.fromEntries(mine.map((c) => [c.stage, c.n])),
          members: mine.reduce((s, c) => s + c.n, 0),
        };
      });
    },
    async getRole(email, id) {
      const rows = await db().query<RoleRow>(
        "select id, recruiter_email, title, place, brief, created_at, closed_at from roles where id = $1 and recruiter_email = $2",
        [id, email],
      );
      return rows[0] ? toRole(rows[0]) : null;
    },
    async updateRole(email, id, input) {
      const rows = await db().query(
        "update roles set title = $3, place = $4, brief = $5 where id = $1 and recruiter_email = $2 returning id",
        [id, email, input.title, input.place, input.brief],
      );
      return rows.length > 0;
    },
    async members(email, roleId) {
      const rows = await db().query<{
        role_id: string;
        slug: string;
        stage: Stage;
        note: string;
        added_at: unknown;
        stage_at: unknown;
      }>(
        `select m.role_id, m.slug, m.stage, m.note, m.added_at, m.stage_at from role_members m
           join roles r on r.id = m.role_id where m.role_id = $1 and r.recruiter_email = $2 order by m.stage_at desc`,
        [roleId, email],
      );
      return rows.map((r) => ({
        roleId: r.role_id,
        slug: r.slug,
        stage: r.stage,
        note: r.note,
        addedAt: iso(r.added_at),
        stageAt: iso(r.stage_at),
      }));
    },
    async rolesFor(email, slug) {
      const rows = await db().query<{ role_id: string; title: string; stage: Stage }>(
        `select m.role_id, r.title, m.stage from role_members m join roles r on r.id = m.role_id
          where r.recruiter_email = $1 and m.slug = $2 order by r.created_at desc`,
        [email, slug],
      );
      return rows.map((r) => ({ roleId: r.role_id, title: r.title, stage: r.stage }));
    },
    async addMember(email, roleId, slug, stage, note, now) {
      if (!(await ownsRole(email, roleId))) return false;
      const rows = await db().query(
        `insert into role_members (role_id, slug, stage, note, added_at, stage_at) values ($1, $2, $3, $4, $5, $5)
         on conflict (role_id, slug) do nothing returning slug`,
        [roleId, slug, stage, note, now.toISOString()],
      );
      if (rows.length === 0) return "exists";
      await db().query(
        "insert into role_events (role_id, slug, from_stage, to_stage, at) values ($1, $2, null, $3, $4)",
        [roleId, slug, stage, now.toISOString()],
      );
      return "added";
    },
    async moveMember(email, roleId, slug, stage, now) {
      if (!(await ownsRole(email, roleId))) return false;
      const prev = await db().query<{ stage: Stage }>(
        "select stage from role_members where role_id = $1 and slug = $2",
        [roleId, slug],
      );
      if (!prev[0]) return false;
      if (prev[0].stage === stage) return true;
      await db().batch([
        {
          text: "update role_members set stage = $3, stage_at = $4 where role_id = $1 and slug = $2",
          params: [roleId, slug, stage, now.toISOString()],
        },
        {
          text: "insert into role_events (role_id, slug, from_stage, to_stage, at) values ($1, $2, $3, $4, $5)",
          params: [roleId, slug, prev[0].stage, stage, now.toISOString()],
        },
      ]);
      return true;
    },
    async noteMember(email, roleId, slug, note) {
      if (!(await ownsRole(email, roleId))) return false;
      return (
        (
          await db().query("update role_members set note = $3 where role_id = $1 and slug = $2 returning slug", [
            roleId,
            slug,
            note,
          ])
        ).length > 0
      );
    },
    async removeMember(email, roleId, slug) {
      if (!(await ownsRole(email, roleId))) return false;
      return (
        (await db().query("delete from role_members where role_id = $1 and slug = $2 returning slug", [roleId, slug]))
          .length > 0
      );
    },

    async createAssessment(email, roleId, a, now) {
      if (!(await ownsRole(email, roleId))) return null;
      await db().query(
        `insert into assessments (id, role_id, recruiter_email, title, instructions, time_limit_min, pass_mark, one_per_screen, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)`,
        [a.id, roleId, email, a.title, a.instructions, a.timeLimitMin, a.passMark, a.onePerScreen, now.toISOString()],
      );
      return this.getAssessment(email, a.id);
    },
    async updateAssessment(email, id, a, now) {
      const rows = await db().query(
        `update assessments set title = $3, instructions = $4, time_limit_min = $5, pass_mark = $6, one_per_screen = $7, updated_at = $8
          where id = $1 and recruiter_email = $2 returning id`,
        [id, email, a.title, a.instructions, a.timeLimitMin, a.passMark, a.onePerScreen, now.toISOString()],
      );
      return rows.length > 0;
    },
    async listAssessments(email, roleId) {
      const rows = await db().query<AssessmentRow>(
        `select ${ASSESSMENT_COLS} from assessments a where a.role_id = $1 and a.recruiter_email = $2 order by a.created_at desc`,
        [roleId, email],
      );
      return rows.map(toAssessment);
    },
    async getAssessment(email, id) {
      const rows = await db().query<AssessmentRow>(
        `select ${ASSESSMENT_COLS} from assessments a where a.id = $1 and a.recruiter_email = $2`,
        [id, email],
      );
      return rows[0] ? toAssessment(rows[0]) : null;
    },
    async items(assessmentId) {
      const rows = await db().query<ItemRow>(
        "select id, position, section, kind, prompt, options, answer_key, guide, points, config from assessment_items where assessment_id = $1 order by position, id",
        [assessmentId],
      );
      return rows.map(toItem);
    },
    async putItem(email, assessmentId, it) {
      if (!(await ownsAssessment(email, assessmentId))) return false;
      if (await isLocked(assessmentId)) return "locked";
      await db().query(
        `insert into assessment_items (id, assessment_id, position, section, kind, prompt, options, answer_key, guide, points, config)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         on conflict (id) do update set section = excluded.section, kind = excluded.kind, prompt = excluded.prompt,
           options = excluded.options, answer_key = excluded.answer_key, guide = excluded.guide, points = excluded.points,
           config = excluded.config
         where assessment_items.assessment_id = excluded.assessment_id`,
        [
          it.id,
          assessmentId,
          it.position,
          it.section,
          it.kind,
          it.prompt,
          JSON.stringify(it.options),
          it.answerKey ? JSON.stringify(it.answerKey) : null,
          JSON.stringify(it.guide),
          it.points,
          JSON.stringify(it.config ?? {}),
        ],
      );
      return "ok";
    },
    async deleteItem(email, assessmentId, itemId) {
      if (!(await ownsAssessment(email, assessmentId))) return false;
      if (await isLocked(assessmentId)) return "locked";
      await db().query("delete from assessment_items where id = $1 and assessment_id = $2", [itemId, assessmentId]);
      return "ok";
    },
    async moveItem(email, assessmentId, itemId, direction) {
      if (!(await ownsAssessment(email, assessmentId))) return false;
      const list = await this.items(assessmentId);
      const i = list.findIndex((x) => x.id === itemId);
      const j = i + direction;
      if (i < 0 || j < 0 || j >= list.length) return false;
      const order = [...list];
      [order[i], order[j]] = [order[j]!, order[i]!];
      // Positions are rewritten 0..n-1 so gaps or ties left by deletes never confuse the order.
      await db().batch(
        order.map((x, k) => ({ text: "update assessment_items set position = $2 where id = $1", params: [x.id, k] })),
      );
      return true;
    },
    locked: isLocked,

    async invitesSince(email, since) {
      return (
        await db().query<{ n: number }>(
          "select count(*)::int as n from assessment_invites where recruiter_email = $1 and sent_at >= $2",
          [email, since.toISOString()],
        )
      )[0]!.n;
    },
    async schedule(email, assessmentId, args) {
      if (!(await ownsAssessment(email, assessmentId))) return { ok: false, reason: "ALLOWANCE", left: 0 };
      const already = new Set(
        (
          await db().query<{ slug: string }>("select slug from assessment_invites where assessment_id = $1", [
            assessmentId,
          ])
        ).map((r) => r.slug),
      );
      const fresh = args.slugs.map((s, k) => ({ slug: s, id: args.ids[k]! })).filter((x) => !already.has(x.slug));
      const used = await this.invitesSince(email, args.since);
      const left = Math.max(0, args.limit - used);
      if (fresh.length > left) return { ok: false, reason: "ALLOWANCE", left };
      // The lock and the count run again inside the transaction: a second send at the same moment waits here, then
      // inserts nothing if the first one used the allowance up.
      await db().batch([
        { text: "select pg_advisory_xact_lock(hashtext($1))", params: [`allowance:${email}`] },
        {
          text: "update assessments set opens_at = $2, closes_at = $3, invite_message = coalesce($5, ''), reminder_hours = coalesce($6, 24), updated_at = $4 where id = $1",
          params: [
            assessmentId,
            args.opensAt,
            args.closesAt,
            args.now.toISOString(),
            args.message ?? "",
            args.reminderHours ?? 24,
          ],
        },
        ...fresh.map((f) => ({
          text: `insert into assessment_invites (id, assessment_id, recruiter_email, slug, status, sent_at)
                 select $1, $2, $3, $4, 'invited', $5
                  where (select count(*) from assessment_invites where recruiter_email = $3 and sent_at >= $6) < $7
                 on conflict (assessment_id, slug) do nothing`,
          params: [f.id, assessmentId, email, f.slug, args.now.toISOString(), args.since.toISOString(), args.limit],
        })),
      ]);
      const sent = (
        await db().query<{ n: number }>(
          "select count(*)::int as n from assessment_invites where id = any($1::uuid[])",
          [fresh.map((f) => f.id)],
        )
      )[0]!.n;
      if (sent < fresh.length) return { ok: false, reason: "ALLOWANCE", left: Math.max(0, left - sent) };
      return { ok: true, sent };
    },
    claimReminders: (now) => claimReminders(db(), now),
    async activity(email, limit) {
      const rows = await db().query<{
        kind: ActivityRow["kind"];
        at: unknown;
        slug: string;
        about: string;
        from_stage: Stage | null;
        to_stage: Stage | null;
        points: string | number | null;
      }>(
        `select * from (
           select 'stage' as kind, e.at, e.slug, r.title as about, e.from_stage, e.to_stage, null::numeric as points
             from role_events e join roles r on r.id = e.role_id where r.recruiter_email = $1
           union all
           select 'mark', m.at, i.slug, a.title, null, null, m.points
             from assessment_marks m join assessment_invites i on i.id = m.invite_id
             join assessments a on a.id = i.assessment_id
            where a.recruiter_email = $1 and m.source = 'recruiter'
           union all
           select 'sent', i.sent_at, i.slug, a.title, null, null, null
             from assessment_invites i join assessments a on a.id = i.assessment_id where i.recruiter_email = $1
           union all
           select 'submitted', i.submitted_at, i.slug, a.title, null, null, null
             from assessment_invites i join assessments a on a.id = i.assessment_id
            where i.recruiter_email = $1 and i.submitted_at is not null
         ) x order by at desc limit $2`,
        [email, limit],
      );
      return rows.map((r) => ({
        kind: r.kind,
        at: iso(r.at),
        slug: r.slug,
        about: r.about,
        fromStage: r.from_stage,
        toStage: r.to_stage,
        points: r.points === null ? null : Number(r.points),
      }));
    },
    async invites(email, assessmentId) {
      const rows = await db().query<InviteRow>(
        `select ${INVITE_COLS} from assessment_invites i where i.assessment_id = $1 and i.recruiter_email = $2 order by i.sent_at, i.slug`,
        [assessmentId, email],
      );
      return rows.map(toInvite);
    },
    async invite(email, inviteId) {
      const rows = await db().query<InviteRow>(
        `select ${INVITE_COLS} from assessment_invites i where i.id = $1 and i.recruiter_email = $2`,
        [inviteId, email],
      );
      return rows[0] ? toInvite(rows[0]) : null;
    },
    async inviteUnscoped(inviteId) {
      const rows = await db().query<InviteRow>(`select ${INVITE_COLS} from assessment_invites i where i.id = $1`, [
        inviteId,
      ]);
      return rows[0] ? toInvite(rows[0]) : null;
    },
    async extendInvite(email, inviteId, extraMinutes, reason) {
      return (
        (
          await db().query(
            "update assessment_invites set extra_minutes = $3, extra_reason = $4 where id = $1 and recruiter_email = $2 returning id",
            [inviteId, email, extraMinutes, reason],
          )
        ).length > 0
      );
    },

    invitesForSlug: (slug) => candidateSide("i.slug = $1", [slug]),
    async inviteForSlug(slug, inviteId) {
      return (await candidateSide("i.slug = $1 and i.id = $2", [slug, inviteId]))[0] ?? null;
    },
    async respond(slug, inviteId, accept, now) {
      return (
        (
          await db().query(
            `update assessment_invites set status = $3, responded_at = $4 where id = $1 and slug = $2 and status = 'invited' returning id`,
            [inviteId, slug, accept ? "accepted" : "declined", now.toISOString()],
          )
        ).length > 0
      );
    },
    async start(slug, inviteId, now) {
      return (
        (
          await db().query(
            `update assessment_invites i set status = 'in_progress', started_at = $3
             from assessments a
            where i.id = $1 and i.slug = $2 and a.id = i.assessment_id and i.status in ('invited', 'accepted')
              and (a.opens_at is null or a.opens_at <= $3) and (a.closes_at is null or a.closes_at > $3)
           returning i.id`,
            [inviteId, slug, now.toISOString()],
          )
        ).length > 0
      );
    },
    async saveAnswer(inviteId, itemId, value, now) {
      await db().query(
        `insert into assessment_answers (invite_id, item_id, value, updated_at) values ($1, $2, $3, $4)
         on conflict (invite_id, item_id) do update set value = excluded.value, updated_at = excluded.updated_at`,
        [inviteId, itemId, JSON.stringify(value), now.toISOString()],
      );
    },
    async answers(inviteId) {
      const rows = await db().query<{ item_id: string; value: unknown }>(
        "select item_id, value from assessment_answers where invite_id = $1",
        [inviteId],
      );
      return new Map(rows.map((r) => [r.item_id, json<AnswerValue>(r.value)]));
    },
    async submit(inviteId, now) {
      return (
        (
          await db().query(
            "update assessment_invites set status = 'submitted', submitted_at = $2 where id = $1 and status = 'in_progress' returning id",
            [inviteId, now.toISOString()],
          )
        ).length > 0
      );
    },
    async logEvent(inviteId, kind, detail, now) {
      await db().query("insert into assessment_events (invite_id, kind, detail, at) values ($1, $2, $3, $4)", [
        inviteId,
        kind,
        detail.slice(0, 200),
        now.toISOString(),
      ]);
    },
    async events(inviteId) {
      const rows = await db().query<{ kind: EventKind; detail: string; at: unknown }>(
        "select kind, detail, at from assessment_events where invite_id = $1 order by at, id",
        [inviteId],
      );
      return rows.map((r) => ({ kind: r.kind, detail: r.detail, at: iso(r.at) }));
    },
    async markAlerted(inviteId, now) {
      return (
        (
          await db().query(
            "update assessment_invites set alerted_at = $2 where id = $1 and alerted_at is null returning id",
            [inviteId, now.toISOString()],
          )
        ).length > 0
      );
    },
    async rate(slug, inviteId, rating, note) {
      return (
        (
          await db().query(
            "update assessment_invites set rating = $3, rating_note = $4 where id = $1 and slug = $2 and status = 'submitted' returning id",
            [inviteId, slug, rating, note],
          )
        ).length > 0
      );
    },
    async noteFromCandidate(slug, inviteId, note) {
      return (
        (
          await db().query(
            "update assessment_invites set candidate_note = $3 where id = $1 and slug = $2 and status = 'submitted' returning id",
            [inviteId, slug, note],
          )
        ).length > 0
      );
    },

    async addMark(inviteId, itemId, m, now) {
      await db().query(
        "insert into assessment_marks (invite_id, item_id, points, source, comment, quote, confidence, at, reviewer_email) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [
          inviteId,
          itemId,
          m.points,
          m.source,
          m.comment ?? "",
          m.quote ?? "",
          m.confidence ?? "",
          now.toISOString(),
          m.by ?? "",
        ],
      );
    },
    async marks(inviteId) {
      const rows = await db().query<{
        item_id: string;
        points: unknown;
        source: MarkSource;
        comment: string;
        quote: string;
        confidence: string;
        at: unknown;
        reviewer_email: string;
      }>(
        "select item_id, points, source, comment, quote, confidence, at, reviewer_email from assessment_marks where invite_id = $1 order by at, id",
        [inviteId],
      );
      return rows.map((r) => ({
        itemId: r.item_id,
        points: Number(r.points),
        source: r.source,
        comment: r.comment,
        quote: r.quote,
        confidence: r.confidence,
        at: iso(r.at),
        ...(r.reviewer_email ? { by: r.reviewer_email } : {}),
      }));
    },

    async putFile(f, now) {
      await db().query(
        `insert into assessment_files (id, item_id, invite_id, name, mime, size, bytes, created_at)
         values ($1, $2, $3, $4, $5, $6, decode($7, 'base64'), $8)`,
        [f.id, f.itemId, f.inviteId, f.name, f.mime, f.bytes.byteLength, toB64(f.bytes), now.toISOString()],
      );
    },
    async fileMeta(id) {
      const rows = await db().query<{
        id: string;
        item_id: string;
        invite_id: string | null;
        name: string;
        mime: string;
        size: number;
        created_at: unknown;
      }>("select id, item_id, invite_id, name, mime, size, created_at from assessment_files where id = $1", [id]);
      const r = rows[0];
      return r
        ? {
            id: r.id,
            itemId: r.item_id,
            inviteId: r.invite_id,
            name: r.name,
            mime: r.mime,
            size: r.size,
            createdAt: iso(r.created_at),
          }
        : null;
    },
    async fileBytes(id) {
      const rows = await db().query<{ b64: string }>(
        "select encode(bytes, 'base64') as b64 from assessment_files where id = $1",
        [id],
      );
      return rows[0] ? new Uint8Array(Buffer.from(rows[0].b64.replace(/\s/g, ""), "base64")) : null;
    },
    async filesForItem(itemId, inviteId) {
      const rows = await db().query<{
        id: string;
        item_id: string;
        invite_id: string | null;
        name: string;
        mime: string;
        size: number;
        created_at: unknown;
      }>(
        `select id, item_id, invite_id, name, mime, size, created_at from assessment_files
          where item_id = $1 and ${inviteId ? "invite_id = $2" : "invite_id is null"} order by created_at desc`,
        inviteId ? [itemId, inviteId] : [itemId],
      );
      return rows.map((r) => ({
        id: r.id,
        itemId: r.item_id,
        inviteId: r.invite_id,
        name: r.name,
        mime: r.mime,
        size: r.size,
        createdAt: iso(r.created_at),
      }));
    },
    async itemContext(itemId) {
      const rows = await db().query<{ assessment_id: string; recruiter_email: string; kind: Item["kind"] }>(
        "select i.assessment_id, a.recruiter_email, i.kind from assessment_items i join assessments a on a.id = i.assessment_id where i.id = $1",
        [itemId],
      );
      return rows[0]
        ? { assessmentId: rows[0].assessment_id, recruiterEmail: rows[0].recruiter_email, kind: rows[0].kind }
        : null;
    },
    async setStrict(email, id, strict, badgeSkill, now) {
      if (!(await ownsAssessment(email, id))) return false;
      if (await isLocked(id)) return "locked";
      await db().query(
        "update assessments set strict = $3, badge_skill = $4, updated_at = $5 where id = $1 and recruiter_email = $2",
        [
          id,
          email,
          JSON.stringify({ camera: Boolean(strict.camera), screen: Boolean(strict.screen) }),
          badgeSkill,
          now.toISOString(),
        ],
      );
      return "ok";
    },

    async addReviewer(owner, assessmentId, reviewer, now) {
      if (!(await ownsAssessment(owner, assessmentId))) return false;
      if (reviewer === owner) return "self";
      const exists = await db().query<{ email: string }>("select email from recruiters where email = $1", [reviewer]);
      if (!exists[0]) return "no-account";
      const rows = await db().query(
        "insert into assessment_reviewers (assessment_id, email, added_at) values ($1, $2, $3) on conflict do nothing returning email",
        [assessmentId, reviewer, now.toISOString()],
      );
      return rows.length ? "added" : "exists";
    },
    async removeReviewer(owner, assessmentId, reviewer) {
      if (!(await ownsAssessment(owner, assessmentId))) return false;
      return (
        (
          await db().query("delete from assessment_reviewers where assessment_id = $1 and email = $2 returning email", [
            assessmentId,
            reviewer,
          ])
        ).length > 0
      );
    },
    async reviewers(assessmentId) {
      const rows = await db().query<{ email: string; name: string; added_at: unknown }>(
        `select v.email, r.name, v.added_at from assessment_reviewers v join recruiters r on r.email = v.email
          where v.assessment_id = $1 order by v.added_at`,
        [assessmentId],
      );
      return rows.map((r) => ({ email: r.email, name: r.name, addedAt: iso(r.added_at) }));
    },
    async sharedWith(email) {
      const rows = await db().query<AssessmentRow & { role_title: string; owner_name: string }>(
        `select ${ASSESSMENT_COLS}, r.title as role_title, rc.name as owner_name
           from assessment_reviewers v join assessments a on a.id = v.assessment_id
           join roles r on r.id = a.role_id join recruiters rc on rc.email = a.recruiter_email
          where v.email = $1 order by v.added_at desc`,
        [email],
      );
      return rows.map((r) => ({ ...toAssessment(r), roleTitle: r.role_title, ownerName: r.owner_name }));
    },
    async access(email, assessmentId) {
      const rows = await db().query<AssessmentRow & { reviewer: string | null }>(
        `select ${ASSESSMENT_COLS}, v.email as reviewer from assessments a
           left join assessment_reviewers v on v.assessment_id = a.id and v.email = $2
          where a.id = $1 and (a.recruiter_email = $2 or v.email is not null)`,
        [assessmentId, email],
      );
      const r = rows[0];
      if (!r) return null;
      return { assessment: toAssessment(r), as: r.recruiter_email === email ? "owner" : "reviewer" };
    },
    async inviteAccess(email, inviteId) {
      const rows = await db().query<InviteRow>(`select ${INVITE_COLS} from assessment_invites i where i.id = $1`, [
        inviteId,
      ]);
      if (!rows[0]) return null;
      const a = await this.access(email, rows[0].assessment_id);
      return a ? { invite: toInvite(rows[0]), as: a.as } : null;
    },
    async invitesOf(assessmentId) {
      const rows = await db().query<InviteRow>(
        `select ${INVITE_COLS} from assessment_invites i where i.assessment_id = $1 order by i.sent_at, i.slug`,
        [assessmentId],
      );
      return rows.map(toInvite);
    },

    async addPin(inviteId, itemId, author, x, y, note, id, now) {
      await db().query(
        "insert into assessment_pins (id, invite_id, item_id, author_email, x, y, note, at) values ($1, $2, $3, $4, $5, $6, $7, $8)",
        [id, inviteId, itemId, author, x, y, note, now.toISOString()],
      );
    },
    async pins(inviteId) {
      const rows = await db().query<{
        id: string;
        item_id: string;
        author_email: string;
        x: unknown;
        y: unknown;
        note: string;
        at: unknown;
      }>("select id, item_id, author_email, x, y, note, at from assessment_pins where invite_id = $1 order by at, id", [
        inviteId,
      ]);
      return rows.map((r) => ({
        id: r.id,
        itemId: r.item_id,
        author: r.author_email,
        x: Number(r.x),
        y: Number(r.y),
        note: r.note,
        at: iso(r.at),
      }));
    },

    async putMedia(m, now) {
      await db().query(
        `insert into assessment_media (id, invite_id, item_id, kind, mime, size, seconds, bytes, transcript, transcript_source, flags, created_at, purge_after)
         values ($1, $2, $3, $4, $5, $6, $7, decode($8, 'base64'), $9, $10, $11, $12, $13)`,
        [
          m.id,
          m.inviteId,
          m.itemId,
          m.kind,
          m.mime,
          m.bytes.byteLength,
          m.seconds,
          toB64(m.bytes),
          m.transcript,
          m.transcriptSource,
          JSON.stringify(m.flags ?? []),
          now.toISOString(),
          m.kind === "recording" ? null : new Date(now.getTime() + 90 * 86_400_000).toISOString(),
        ],
      );
    },
    async media(inviteId) {
      const rows = await db().query<MediaRow>(
        `select ${MEDIA_COLS} from assessment_media where invite_id = $1 order by created_at, id`,
        [inviteId],
      );
      return rows.map(toMedia);
    },
    async mediaMeta(id) {
      const rows = await db().query<MediaRow>(`select ${MEDIA_COLS} from assessment_media where id = $1`, [id]);
      return rows[0] ? toMedia(rows[0]) : null;
    },

    async assessmentsOf(email) {
      const rows = await db().query<AssessmentRow>(
        `select ${ASSESSMENT_COLS} from assessments a where a.recruiter_email = $1 order by a.created_at desc`,
        [email],
      );
      return rows.map(toAssessment);
    },
    async itemsOfMany(ids) {
      const out = new Map<string, Item[]>(ids.map((id) => [id, []]));
      if (!ids.length) return out;
      const rows = await db().query<ItemRow & { assessment_id: string }>(
        "select id, assessment_id, position, section, kind, prompt, options, answer_key, guide, points, config from assessment_items where assessment_id = any($1::uuid[]) order by position, id",
        [ids],
      );
      for (const r of rows) out.get(r.assessment_id)?.push(toItem(r));
      return out;
    },
    async invitesOfMany(ids) {
      if (!ids.length) return [];
      const rows = await db().query<InviteRow>(
        `select ${INVITE_COLS} from assessment_invites i where i.assessment_id = any($1::uuid[]) order by i.sent_at, i.slug`,
        [ids],
      );
      return rows.map(toInvite);
    },
    async marksOfMany(ids) {
      const out = new Map<string, Mark[]>(ids.map((id) => [id, []]));
      if (!ids.length) return out;
      const rows = await db().query<{
        invite_id: string;
        item_id: string;
        points: unknown;
        source: MarkSource;
        comment: string;
        quote: string;
        confidence: string;
        at: unknown;
        reviewer_email: string;
      }>(
        "select invite_id, item_id, points, source, comment, '' as quote, confidence, at, reviewer_email from assessment_marks where invite_id = any($1::uuid[]) order by at, id",
        [ids],
      );
      for (const r of rows)
        out.get(r.invite_id)?.push({
          itemId: r.item_id,
          points: Number(r.points),
          source: r.source,
          comment: r.comment,
          quote: r.quote,
          confidence: r.confidence,
          at: iso(r.at),
          ...(r.reviewer_email ? { by: r.reviewer_email } : {}),
        });
      return out;
    },
    async awardBadge(b) {
      return (
        (
          await db().query(
            `insert into candidate_badges (invite_id, slug, skill, company, score_pct, shown, earned_at)
             values ($1, $2, $3, $4, $5, false, $6) on conflict (invite_id) do nothing returning invite_id`,
            [b.inviteId, b.slug, b.skill, b.company, b.scorePct, b.earnedAt],
          )
        ).length > 0
      );
    },
    async badges(slug, onlyShown) {
      const rows = await db().query<BadgeRow>(
        `select invite_id, slug, skill, company, score_pct, shown, earned_at from candidate_badges
          where slug = $1 ${onlyShown ? "and shown" : ""} order by earned_at desc`,
        [slug],
      );
      return rows.map(toBadge);
    },
    async showBadge(slug, inviteId, shown) {
      return (
        (
          await db().query(
            "update candidate_badges set shown = $3 where invite_id = $1 and slug = $2 returning invite_id",
            [inviteId, slug, shown],
          )
        ).length > 0
      );
    },
    async addPractice(slug, p) {
      await db().query(
        "insert into practice_attempts (id, slug, template_id, score, max, at) values ($1, $2, $3, $4, $5, $6)",
        [p.id, slug, p.templateId, p.score, p.max, p.at],
      );
    },
    async practice(slug, limit) {
      const rows = await db().query<{ id: string; template_id: string; score: unknown; max: number; at: unknown }>(
        "select id, template_id, score, max, at from practice_attempts where slug = $1 order by at desc limit $2",
        [slug, limit],
      );
      return rows.map((r) => ({
        id: r.id,
        templateId: r.template_id,
        score: Number(r.score),
        max: r.max,
        at: iso(r.at),
      }));
    },
  };
}
