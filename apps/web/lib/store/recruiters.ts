import { isUniqueViolation, iso, type Db } from "../db/types";

/** Recruiter accounts and their shortlists. A recruiter signs in like anyone else but owns no page. */

export type RecruiterRecord = {
  email: string;
  name: string;
  company: string;
  createdAt: string;
  trialUntil: string;
  paidUntil?: string;
  /** Set while an admin has paused the account. */
  suspendedAt?: string;
  isDemo: boolean;
};

export type ShortlistEntry = { slug: string; note: string; createdAt: string };

type Row = {
  email: string;
  name: string;
  company: string;
  created_at: unknown;
  trial_until: unknown;
  paid_until: unknown;
  suspended_at: unknown;
  is_demo: boolean;
};

const COLUMNS = "email, name, company, created_at, trial_until, paid_until, suspended_at, is_demo";

const toRecord = (r: Row): RecruiterRecord => ({
  email: r.email,
  name: r.name,
  company: r.company,
  createdAt: iso(r.created_at),
  trialUntil: iso(r.trial_until),
  ...(r.paid_until ? { paidUntil: iso(r.paid_until) } : {}),
  ...(r.suspended_at ? { suspendedAt: iso(r.suspended_at) } : {}),
  isDemo: r.is_demo,
});

/** Most saved candidates one recruiter can keep: enough for real use, bounded so a page always loads quickly. */
export const SHORTLIST_MAX = 200;

export interface RecruiterStore {
  get(email: string): Promise<RecruiterRecord | null>;
  /** False when the email already has a recruiter account. */
  create(r: RecruiterRecord): Promise<boolean>;
  list(): Promise<RecruiterRecord[]>;
  remove(email: string): Promise<void>;
  shortlist(email: string): Promise<ShortlistEntry[]>;
  /** Adds or updates a note. "full" at SHORTLIST_MAX; false when the page does not exist. */
  save(email: string, slug: string, note: string, now: Date): Promise<true | false | "full">;
  unsave(email: string, slug: string): Promise<boolean>;
  /** Changes the name and company shown to candidates. False when there is no such recruiter. */
  updateProfile(email: string, name: string, company: string): Promise<boolean>;
  /** When Notifications were last opened; null when never. */
  noticesSeenAt(email: string): Promise<string | null>;
  markNoticesSeen(email: string, at: Date): Promise<void>;
}

export function recruiterStore(db: () => Db): RecruiterStore {
  return {
    async get(email) {
      const rows = await db().query<Row>(`select ${COLUMNS} from recruiters where email = $1`, [email.toLowerCase()]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async create(r) {
      try {
        await db().query(
          `insert into recruiters (email, name, company, created_at, trial_until, paid_until, is_demo)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [r.email.toLowerCase(), r.name, r.company, r.createdAt, r.trialUntil, r.paidUntil ?? null, r.isDemo],
        );
        return true;
      } catch (err) {
        if (isUniqueViolation(err, "recruiters_pkey")) return false;
        throw err;
      }
    },
    async list() {
      const rows = await db().query<Row>(`select ${COLUMNS} from recruiters order by created_at desc`);
      return rows.map(toRecord);
    },
    async updateProfile(email, name, company) {
      const rows = await db().query("update recruiters set name = $2, company = $3 where email = $1 returning email", [
        email.toLowerCase(),
        name,
        company,
      ]);
      return rows.length > 0;
    },
    async noticesSeenAt(email) {
      const rows = await db().query<{ notices_seen_at: unknown }>(
        "select notices_seen_at from recruiters where email = $1",
        [email.toLowerCase()],
      );
      return rows[0]?.notices_seen_at ? iso(rows[0].notices_seen_at) : null;
    },
    async markNoticesSeen(email, at) {
      // Only ever forward: a slow request cannot move the mark back and make old notices unread again.
      await db().query(
        "update recruiters set notices_seen_at = greatest(coalesce(notices_seen_at, $2), $2) where email = $1",
        [email.toLowerCase(), at.toISOString()],
      );
    },
    async remove(email) {
      await db().query("delete from recruiters where email = $1", [email.toLowerCase()]);
    },
    async shortlist(email) {
      const rows = await db().query<{ slug: string; note: string; created_at: unknown }>(
        "select slug, note, created_at from shortlist_entries where recruiter_email = $1 order by created_at desc",
        [email.toLowerCase()],
      );
      return rows.map((r) => ({ slug: r.slug, note: r.note, createdAt: iso(r.created_at) }));
    },
    async save(email, slug, note, now) {
      const key = email.toLowerCase();
      // The count and the insert are one statement, so two quick saves cannot both slip past the limit.
      try {
        const rows = await db().query<{ slug: string }>(
          `insert into shortlist_entries (recruiter_email, slug, note, created_at)
           select $1, $2, $3, $4
           where (select count(*) from shortlist_entries where recruiter_email = $1) < $5
              or exists (select 1 from shortlist_entries where recruiter_email = $1 and slug = $2)
           on conflict (recruiter_email, slug) do update set note = excluded.note
           returning slug`,
          [key, slug, note, now.toISOString(), SHORTLIST_MAX],
        );
        return rows.length > 0 ? true : "full";
      } catch (err) {
        // 23503: the page does not exist (foreign key violation).
        if (typeof err === "object" && err !== null && (err as { code?: unknown }).code === "23503") return false;
        throw err;
      }
    },
    async unsave(email, slug) {
      const rows = await db().query(
        "delete from shortlist_entries where recruiter_email = $1 and slug = $2 returning slug",
        [email.toLowerCase(), slug],
      );
      return rows.length > 0;
    },
  };
}
