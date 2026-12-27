import type { ProductId } from "@dosinex/shared/billing";
import { DEMO_EMAIL_LIKE, DEMO_SLUG_LIKE } from "../../content/demo-filter";
import { FOUL_KINDS, GRACE_MS, type Stage, type StoredStatus } from "../../content/assessments";
import { iso, type Db } from "../db/types";

/*
 * What the admin console reads and changes on the hiring side and in payments. These queries cross accounts on purpose,
 * so they live apart from the stores the product uses, which are always limited to one recruiter. Demo rows are left out
 * of every one. A candidate's answers, recordings and camera pictures are never selected here: they were shared with the
 * recruiter only.
 */

export const RECRUITER_STATUSES = ["trial", "paid", "ended", "suspended"] as const;
export type RecruiterStatus = (typeof RECRUITER_STATUSES)[number];
export const ASSESSMENT_STATUSES = ["draft", "open", "closed"] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];
export const PAYMENT_STATUSES = ["paid", "pending", "review", "failed"] as const;
export type PaymentStatusName = (typeof PAYMENT_STATUSES)[number];

export type AdminRecruiter = {
  /** Stands in for the email in addresses, so an email never ends up in a URL or a server log. */
  id: string;
  email: string;
  name: string;
  company: string;
  createdAt: string;
  trialUntil: string;
  paidUntil: string | null;
  status: RecruiterStatus;
  roles: number;
  assessments: number;
  invited: number;
};
export type AdminRole = {
  id: string;
  title: string;
  place: string;
  createdAt: string;
  closedAt: string | null;
  stages: Partial<Record<Stage, number>>;
  people: number;
};
export type AdminAssessment = {
  id: string;
  title: string;
  roleTitle: string;
  recruiterId: string;
  recruiterName: string;
  company: string;
  status: AssessmentStatus;
  createdAt: string;
  opensAt: string | null;
  closesAt: string | null;
  timeLimitMin: number;
  questions: number;
  invited: number;
  submitted: number;
};
export type AdminInvite = {
  id: string;
  slug: string;
  name: string;
  status: StoredStatus;
  sentAt: string;
  startedAt: string | null;
  submittedAt: string | null;
  extraMinutes: number;
  /** Times they left the window, pasted and so on. */
  flags: number;
  rating: number | null;
};
export type AdminPayment = {
  reference: string;
  email: string;
  name: string;
  /** Where to open the buyer: a page address, or a recruiter id. Null when the account is gone. */
  slug: string | null;
  recruiterId: string | null;
  product: ProductId;
  amountKobo: number;
  status: PaymentStatusName;
  createdAt: string;
  settledAt: string | null;
  receiptNo: number | null;
};
export type MemberHiring = {
  invites: { assessmentId: string; title: string; company: string; status: StoredStatus; sentAt: string }[];
  badges: { skill: string; company: string; scorePct: number; shown: boolean; earnedAt: string }[];
  practice: { taken: number; lastAt: string | null };
  /** How many recruiters' roles they are in. */
  roles: number;
};

export type Paged<T> = { rows: T[]; total: number };
type Page = { q?: string; page: number; pageSize: number };

export interface AdminHiringStore {
  recruiters(query: Page & { status?: RecruiterStatus }, now: Date): Promise<Paged<AdminRecruiter>>;
  recruiter(id: string, now: Date): Promise<AdminRecruiter | null>;
  rolesOf(email: string): Promise<AdminRole[]>;
  /** False when there is no such recruiter, or nothing changed. */
  setSuspended(email: string, at: Date | null): Promise<boolean>;
  /** Adds days to whatever is left of the trial. Returns the new end, or null when there is no such recruiter. */
  giveDays(email: string, days: number, now: Date): Promise<string | null>;
  purgeRecruiter(email: string): Promise<void>;
  assessments(
    query: Page & { status?: AssessmentStatus; recruiterEmail?: string },
    now: Date,
  ): Promise<Paged<AdminAssessment>>;
  assessment(id: string, now: Date): Promise<AdminAssessment | null>;
  invites(assessmentId: string): Promise<AdminInvite[]>;
  /** Ends the window now. False when it was not open. */
  closeAssessment(id: string, now: Date): Promise<boolean>;
  payments(query: Page & { status?: PaymentStatusName; product?: ProductId }): Promise<Paged<AdminPayment>>;
  payment(reference: string): Promise<AdminPayment | null>;
  paymentsOf(email: string, limit: number): Promise<AdminPayment[]>;
  paymentsOfMember(slug: string, limit: number): Promise<AdminPayment[]>;
  memberHiring(slug: string): Promise<MemberHiring>;
}

const isoOrNull = (v: unknown): string | null => (v ? iso(v) : null);
/** `%` and `_` typed in a search box are letters to look for, not wildcards. */
const like = (q: string | undefined) => (q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null);
const idOf = (column: string) => `left(encode(sha256(convert_to(${column}, 'UTF8')), 'hex'), 20)`;

const RECRUITER_STATUS = `case when rc.suspended_at is not null then 'suspended'
  when rc.paid_until > $1::timestamptz then 'paid'
  when rc.trial_until > $1::timestamptz then 'trial' else 'ended' end`;
const ASSESSMENT_STATUS = `case when a.closes_at is null then 'draft'
  when a.closes_at <= $1::timestamptz then 'closed' else 'open' end`;

type Raw = Record<string, unknown>;
const toRecruiter = (r: Raw): AdminRecruiter => ({
  id: String(r.id),
  email: String(r.email),
  name: String(r.name),
  company: String(r.company),
  createdAt: iso(r.created_at),
  trialUntil: iso(r.trial_until),
  paidUntil: isoOrNull(r.paid_until),
  status: r.status as RecruiterStatus,
  roles: Number(r.roles),
  assessments: Number(r.assessments),
  invited: Number(r.invited),
});
const toAssessment = (r: Raw): AdminAssessment => ({
  id: String(r.id),
  title: String(r.title),
  roleTitle: String(r.role_title),
  recruiterId: String(r.recruiter_id),
  recruiterName: String(r.recruiter_name),
  company: String(r.company),
  status: r.status as AssessmentStatus,
  createdAt: iso(r.created_at),
  opensAt: isoOrNull(r.opens_at),
  closesAt: isoOrNull(r.closes_at),
  timeLimitMin: Number(r.time_limit_min),
  questions: Number(r.questions),
  invited: Number(r.invited),
  submitted: Number(r.submitted),
});
const toPayment = (r: Raw): AdminPayment => ({
  reference: String(r.reference),
  email: String(r.email),
  name: String(r.name ?? "Someone who left"),
  slug: r.slug ? String(r.slug) : null,
  recruiterId: r.recruiter_id ? String(r.recruiter_id) : null,
  product: r.product as ProductId,
  amountKobo: Number(r.amount_kobo),
  status: r.status as PaymentStatusName,
  createdAt: iso(r.created_at),
  settledAt: isoOrNull(r.settled_at),
  receiptNo: r.receipt_no ? Number(r.receipt_no) : null,
});

const RECRUITERS = `select ${idOf("rc.email")} as id, rc.email, rc.name, rc.company, rc.created_at, rc.trial_until,
    rc.paid_until, ${RECRUITER_STATUS} as status,
    (select count(*) from roles r where r.recruiter_email = rc.email)::int as roles,
    (select count(*) from assessments a where a.recruiter_email = rc.email)::int as assessments,
    (select count(*) from assessment_invites i where i.recruiter_email = rc.email)::int as invited
  from recruiters rc where not rc.is_demo and rc.email not like $2`;

const ASSESSMENTS = `select a.id, a.title, r.title as role_title, ${idOf("rc.email")} as recruiter_id,
    rc.name as recruiter_name, rc.company, rc.email as recruiter_email, ${ASSESSMENT_STATUS} as status, a.created_at,
    a.opens_at, a.closes_at, a.time_limit_min,
    (select count(*) from assessment_items x where x.assessment_id = a.id)::int as questions,
    (select count(*) from assessment_invites i where i.assessment_id = a.id)::int as invited,
    (select count(*) from assessment_invites i where i.assessment_id = a.id and (i.status = 'submitted'
      or (i.status = 'in_progress' and i.started_at + make_interval(mins => a.time_limit_min + i.extra_minutes, secs => ${GRACE_MS / 1000}) < $1::timestamptz)))::int as submitted
  from assessments a join roles r on r.id = a.role_id join recruiters rc on rc.email = a.recruiter_email
  where not rc.is_demo and rc.email not like $2`;

const PAYMENTS = `select p.reference, p.email, coalesce(u.name, rc.name) as name, u.slug,
    case when rc.email is null then null else ${idOf("rc.email")} end as recruiter_id,
    p.product, p.amount_kobo, p.status, p.created_at, p.settled_at, p.receipt_no
  from payments p left join users u on u.email = p.email left join recruiters rc on rc.email = p.email
  where p.email not like $1`;

export function adminHiringStore(db: () => Db): AdminHiringStore {
  /** One page of a list and its full count, from the same filtered rows. */
  const paged = async <T>(sql: string, params: unknown[], order: string, page: Page, map: (r: Raw) => T) => {
    const n = params.length;
    const [rows, count] = await Promise.all([
      db().query<Raw>(`${sql} order by ${order} limit $${n + 1}::int offset $${n + 2}::int`, [
        ...params,
        page.pageSize,
        page.page * page.pageSize,
      ]),
      db().query<{ n: number }>(`select count(*)::int as n from (${sql}) counted`, params),
    ]);
    return { rows: rows.map(map), total: Number(count[0]?.n ?? 0) };
  };

  return {
    recruiters: (query, now) =>
      paged(
        `select * from (${RECRUITERS}) t where ($3::text is null or concat_ws(' ', name, company, email) ilike $3)
           and ($4::text is null or status = $4)`,
        [now.toISOString(), DEMO_EMAIL_LIKE, like(query.q), query.status ?? null],
        "created_at desc, id",
        query,
        toRecruiter,
      ),
    async recruiter(id, now) {
      const rows = await db().query<Raw>(`select * from (${RECRUITERS}) t where id = $3`, [
        now.toISOString(),
        DEMO_EMAIL_LIKE,
        id,
      ]);
      return rows[0] ? toRecruiter(rows[0]) : null;
    },
    async rolesOf(email) {
      const [roles, stages] = await Promise.all([
        db().query<Raw>(
          "select id, title, place, created_at, closed_at from roles where recruiter_email = $1 order by created_at desc",
          [email],
        ),
        db().query<{ role_id: string; stage: Stage; n: number }>(
          `select m.role_id, m.stage, count(*)::int as n from role_members m join roles r on r.id = m.role_id
           where r.recruiter_email = $1 group by m.role_id, m.stage`,
          [email],
        ),
      ]);
      return roles.map((r) => {
        const mine = stages.filter((s) => s.role_id === r.id);
        return {
          id: String(r.id),
          title: String(r.title),
          place: String(r.place),
          createdAt: iso(r.created_at),
          closedAt: isoOrNull(r.closed_at),
          stages: Object.fromEntries(mine.map((s) => [s.stage, Number(s.n)])),
          people: mine.reduce((sum, s) => sum + Number(s.n), 0),
        };
      });
    },
    async setSuspended(email, at) {
      const rows = await db().query(
        `update recruiters set suspended_at = $2::timestamptz
         where email = $1 and not is_demo and (suspended_at is null) = ($2::timestamptz is not null) returning email`,
        [email, at?.toISOString() ?? null],
      );
      return rows.length > 0;
    },
    async giveDays(email, days, now) {
      // One statement, so two admins giving days at once both count.
      const rows = await db().query<{ trial_until: unknown }>(
        `update recruiters set trial_until = greatest(trial_until, coalesce(paid_until, trial_until), $3::timestamptz) + make_interval(days => $2::int)
         where email = $1 and not is_demo returning trial_until`,
        [email, days, now.toISOString()],
      );
      return rows[0] ? iso(rows[0].trial_until) : null;
    },
    async purgeRecruiter(email) {
      // Roles, assessments, invitations, answers and saved people go with the recruiter (on delete cascade). Payments stay:
      // they are the business's own records.
      await db().batch([
        { text: "delete from credentials where email = $1", params: [email] },
        { text: "delete from recall_passwords where email = $1", params: [email] },
        { text: "delete from session_epochs where email = $1", params: [email] },
        { text: "delete from recruiters where email = $1 and not is_demo", params: [email] },
      ]);
    },
    assessments: (query, now) =>
      paged(
        `select * from (${ASSESSMENTS}) t
         where ($3::text is null or concat_ws(' ', title, role_title, recruiter_name, company) ilike $3)
           and ($4::text is null or status = $4) and ($5::text is null or recruiter_email = $5)`,
        [now.toISOString(), DEMO_EMAIL_LIKE, like(query.q), query.status ?? null, query.recruiterEmail ?? null],
        "created_at desc, id",
        query,
        toAssessment,
      ),
    async assessment(id, now) {
      const rows = await db().query<Raw>(`select * from (${ASSESSMENTS}) t where id = $3::uuid`, [
        now.toISOString(),
        DEMO_EMAIL_LIKE,
        id,
      ]);
      return rows[0] ? toAssessment(rows[0]) : null;
    },
    async invites(assessmentId) {
      const rows = await db().query<Raw>(
        `select i.id, i.slug, coalesce(u.name, i.slug) as name, i.status, i.sent_at, i.started_at, i.submitted_at,
           i.extra_minutes, i.rating,
           (select count(*) from assessment_events e where e.invite_id = i.id and e.kind = any($2::text[]))::int as flags
         from assessment_invites i left join users u on u.slug = i.slug where i.assessment_id = $1 order by i.sent_at desc, i.id`,
        [assessmentId, [...FOUL_KINDS]],
      );
      return rows.map((r) => ({
        id: String(r.id),
        slug: String(r.slug),
        name: String(r.name),
        status: r.status as StoredStatus,
        sentAt: iso(r.sent_at),
        startedAt: isoOrNull(r.started_at),
        submittedAt: isoOrNull(r.submitted_at),
        extraMinutes: Number(r.extra_minutes),
        flags: Number(r.flags),
        rating: r.rating === null ? null : Number(r.rating),
      }));
    },
    async closeAssessment(id, now) {
      const rows = await db().query(
        `update assessments a set closes_at = $2::timestamptz, updated_at = $2::timestamptz from recruiters rc
         where a.id = $1 and rc.email = a.recruiter_email and not rc.is_demo and a.closes_at > $2::timestamptz returning a.id`,
        [id, now.toISOString()],
      );
      return rows.length > 0;
    },
    payments: (query) =>
      paged(
        `select * from (${PAYMENTS}) t where ($2::text is null or concat_ws(' ', name, 'RCT-' || lpad(receipt_no::text, 6, '0'), reference) ilike $2)
           and ($3::text is null or status = $3) and ($4::text is null or product = $4)`,
        [DEMO_EMAIL_LIKE, like(query.q), query.status ?? null, query.product ?? null],
        "created_at desc, reference",
        query,
        toPayment,
      ),
    async payment(reference) {
      const rows = await db().query<Raw>(`select * from (${PAYMENTS}) t where reference = $2`, [
        DEMO_EMAIL_LIKE,
        reference,
      ]);
      return rows[0] ? toPayment(rows[0]) : null;
    },
    async paymentsOf(email, limit) {
      const rows = await db().query<Raw>(
        `select * from (${PAYMENTS}) t where email = $2 order by created_at desc limit $3::int`,
        [DEMO_EMAIL_LIKE, email, limit],
      );
      return rows.map(toPayment);
    },
    async paymentsOfMember(slug, limit) {
      const rows = await db().query<Raw>(
        `select * from (${PAYMENTS}) t where slug = $2 order by created_at desc limit $3::int`,
        [DEMO_EMAIL_LIKE, slug, limit],
      );
      return rows.map(toPayment);
    },
    async memberHiring(slug) {
      const [invites, badges, practice, roles] = await Promise.all([
        db().query<Raw>(
          `select a.id, a.title, rc.company, i.status, i.sent_at from assessment_invites i
             join assessments a on a.id = i.assessment_id join recruiters rc on rc.email = a.recruiter_email
           where i.slug = $1 and i.slug not like $2 order by i.sent_at desc limit 20`,
          [slug, DEMO_SLUG_LIKE],
        ),
        db().query<Raw>(
          "select skill, company, score_pct, shown, earned_at from candidate_badges where slug = $1 order by earned_at desc",
          [slug],
        ),
        db().query<Raw>("select count(*)::int as n, max(at) as last_at from practice_attempts where slug = $1", [slug]),
        db().query<Raw>("select count(*)::int as n from role_members where slug = $1", [slug]),
      ]);
      return {
        invites: invites.map((r) => ({
          assessmentId: String(r.id),
          title: String(r.title),
          company: String(r.company),
          status: r.status as StoredStatus,
          sentAt: iso(r.sent_at),
        })),
        badges: badges.map((r) => ({
          skill: String(r.skill),
          company: String(r.company),
          scorePct: Number(r.score_pct),
          shown: Boolean(r.shown),
          earnedAt: iso(r.earned_at),
        })),
        practice: { taken: Number(practice[0]?.n ?? 0), lastAt: isoOrNull(practice[0]?.last_at) },
        roles: Number(roles[0]?.n ?? 0),
      };
    },
  };
}
