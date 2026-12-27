import "server-only";
import { DEMO_EMAIL_LIKE, DEMO_SLUG_LIKE } from "../../content/demo-filter";
import { iso, type Db } from "../db/types";

/*
 * What only the admin console needs from Postgres: platform totals in one query, and removing an account with everything
 * it owns. Neither belongs in the stores the product itself uses.
 */

export type PlatformTotals = {
  users: number;
  proUsers: number;
  pages: number;
  publishedPages: number;
  suspendedPages: number;
  savedVersions: number;
};

export type PaymentSummary = {
  /** This month, by what happened to the money. Kobo. */
  month: { paid: number; check: number; notCompleted: number };
  /** Paystack reported something that does not match: a person must look. Any age, newest first. */
  review: { reference: string; name: string; amountKobo: number; at: string }[];
  /** Checkouts started more than a day ago, in the last 30 days, that never got an answer. */
  unconfirmed: number;
};

export interface AdminStore {
  payments(monthStart: Date, now: Date): Promise<PaymentSummary>;
  /** New accounts, enquiries and first publishes for each of the last `days` UTC days, oldest first. */
  daily(days: number, now: Date): Promise<{ signups: number[]; enquiries: number[]; published: number[] }>;
  totals(): Promise<PlatformTotals>;
  /** Row counts of the tables the app owns, for the system page. */
  tableCounts(): Promise<Record<string, number>>;
  /**
   * Deletes an account and everything it owns in one transaction: the account, its sign-in details, its page, its
   * enquiries, its saved tailored CVs and its stored view history. Nothing is left that could be found by the address.
   */
  purgeAccount(who: { email: string; slug: string }): Promise<void>;
}

const TABLES = [
  "users",
  "credentials",
  "session_epochs",
  "sites",
  "leads",
  "tailored_cvs",
  "tailored_undo",
  "stats_daily",
  "stats_projects",
  "stats_cv",
  "recruiters",
  "payments",
  "roles",
  "assessments",
  "assessment_invites",
  "candidate_badges",
  "practice_attempts",
] as const;

/** Tables whose rows belong to an email rather than a page address. */
const EMAIL_COLUMN: Partial<Record<(typeof TABLES)[number], string>> = {
  credentials: "email",
  session_epochs: "email",
  recruiters: "email",
  payments: "email",
  roles: "recruiter_email",
  assessments: "recruiter_email",
  assessment_invites: "recruiter_email",
};

export function adminStore(db: () => Db): AdminStore {
  return {
    async totals() {
      const rows = await db().query<Record<keyof PlatformTotals, number>>(
        // Organic use only: demo accounts and pages are left out of every total.
        `select
           (select count(*) from users where not is_demo and slug not like $1)::int as "users",
           (select count(*) from users where plan = 'pro' and not is_demo and slug not like $1)::int as "proUsers",
           (select count(*) from sites where slug not like $1)::int as "pages",
           (select count(*) from sites where published is not null and slug not like $1)::int as "publishedPages",
           (select count(*) from sites where draft #>> '{settings,status}' = 'suspended' and slug not like $1)::int as "suspendedPages",
           (select count(*) from tailored_cvs where slug not like $1)::int as "savedVersions"`,
        [DEMO_SLUG_LIKE],
      );
      const r = rows[0];
      return {
        users: Number(r?.users ?? 0),
        proUsers: Number(r?.proUsers ?? 0),
        pages: Number(r?.pages ?? 0),
        publishedPages: Number(r?.publishedPages ?? 0),
        suspendedPages: Number(r?.suspendedPages ?? 0),
        savedVersions: Number(r?.savedVersions ?? 0),
      };
    },
    async payments(monthStart, now) {
      const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
      const monthAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
      // "Unconfirmed" is worked out once, the same way for the total and the count.
      const [sums, review] = await Promise.all([
        db().query<{ paid: unknown; to_check: unknown; not_completed: unknown; unconfirmed: number }>(
          `select
             coalesce(sum(amount_kobo) filter (where status = 'paid' and coalesce(settled_at, created_at) >= $1::timestamptz), 0) as paid,
             coalesce(sum(amount_kobo) filter (where status = 'review' and created_at >= $1::timestamptz), 0) as to_check,
             coalesce(sum(amount_kobo) filter (where status in ('failed', 'pending') and created_at >= $1::timestamptz), 0) as not_completed,
             (count(*) filter (where status = 'pending' and created_at < $2::timestamptz and created_at >= $3::timestamptz))::int as unconfirmed
           from payments where email not like $4`,
          [monthStart.toISOString(), dayAgo, monthAgo, DEMO_EMAIL_LIKE],
        ),
        db().query<{ reference: string; name: string | null; amount_kobo: number; created_at: unknown }>(
          `select p.reference, u.name, p.amount_kobo, p.created_at from payments p left join users u on u.email = p.email
           where p.status = 'review' and p.email not like $1 order by p.created_at desc limit 20`,
          [DEMO_EMAIL_LIKE],
        ),
      ]);
      const r = sums[0];
      return {
        month: {
          paid: Number(r?.paid ?? 0),
          check: Number(r?.to_check ?? 0),
          notCompleted: Number(r?.not_completed ?? 0),
        },
        review: review.map((p) => ({
          reference: p.reference,
          name: p.name ?? "Someone who left",
          amountKobo: Number(p.amount_kobo),
          at: iso(p.created_at),
        })),
        unconfirmed: Number(r?.unconfirmed ?? 0),
      };
    },
    async daily(days, now) {
      const rows = await db().query<{ signups: number; enquiries: number; published: number }>(
        `select
           (select count(*) from users u where (u.created_at at time zone 'UTC')::date = d.day and not u.is_demo and u.slug not like $3)::int as signups,
           (select count(*) from leads l where (l.created_at at time zone 'UTC')::date = d.day and l.slug not like $3)::int as enquiries,
           (select count(*) from sites s where (s.first_published_at at time zone 'UTC')::date = d.day and s.slug not like $3)::int as published
         from (select (($1::timestamptz at time zone 'UTC')::date - n) as day from generate_series(0, $2::int - 1) n) d
         order by d.day`,
        [now.toISOString(), days, DEMO_SLUG_LIKE],
      );
      return {
        signups: rows.map((r) => Number(r.signups)),
        enquiries: rows.map((r) => Number(r.enquiries)),
        published: rows.map((r) => Number(r.published)),
      };
    },
    async tableCounts() {
      const counts: Record<string, number> = {};
      // Real rows only: demo rows (by page address or demo email) are not counted. Table names come from the fixed
      // list above, never from input.
      for (const table of TABLES) {
        const emailColumn = EMAIL_COLUMN[table];
        const rows = await db().query<{ n: number }>(
          `select count(*)::int as n from ${table} where ${emailColumn ?? "slug"} not like $1`,
          [emailColumn ? DEMO_EMAIL_LIKE : DEMO_SLUG_LIKE],
        );
        counts[table] = Number(rows[0]?.n ?? 0);
      }
      return counts;
    },
    async purgeAccount({ email, slug }) {
      const e = email.toLowerCase();
      await db().batch([
        { text: "delete from tailored_undo where slug = $1", params: [slug] },
        { text: "delete from tailored_cvs where slug = $1", params: [slug] },
        { text: "delete from leads where slug = $1", params: [slug] },
        { text: "delete from stats_daily where slug = $1", params: [slug] },
        { text: "delete from stats_projects where slug = $1", params: [slug] },
        { text: "delete from stats_cv where slug = $1", params: [slug] },
        { text: "delete from sites where slug = $1", params: [slug] },
        { text: "delete from credentials where email = $1", params: [e] },
        { text: "delete from recall_passwords where email = $1", params: [e] },
        { text: "delete from session_epochs where email = $1", params: [e] },
        { text: "delete from billing_notices where email = $1", params: [e] },
        { text: "delete from outgoing_emails where to_email = $1", params: [e] },
        // Rewards already paid or used stay, like the payments they belong to; what was still open goes with the account.
        {
          text: "delete from referral_rewards where referrer_email = $1 and status = 'open' and payment_ref is null",
          params: [e],
        },
        { text: "update referrals set referred_email = null where referred_email = $1", params: [e] },
        { text: "delete from users where email = $1", params: [e] },
      ]);
    },
  };
}
