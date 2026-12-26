import "server-only";
import type { MailVia } from "@dosinex/shared/outgoing";
import { db } from "../db";
import { iso, type Db } from "../db/types";
import type { OutgoingState, OutgoingWhy } from "../outgoing-states";

/** What the admin sees. Never the words of the email. */
export type OutgoingRow = {
  id: string;
  to: string;
  subject: string;
  state: OutgoingState;
  via: MailVia | null;
  why: OutgoingWhy | null;
  createdAt: string;
  nextAt: string;
  doneAt: string | null;
};
export type Claimed = { id: string; to: string; subject: string; body: string };
type Raw = {
  id: string;
  to_email: string;
  subject: string;
  body: string;
  state: OutgoingState;
  via: MailVia | null;
  why: OutgoingWhy | null;
  created_at: unknown;
  next_at: unknown;
  done_at: unknown;
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** A try that has said nothing for this long was cut off. It may have gone, so it is never repeated by itself. */
const STUCK_MS = 10 * MINUTE;
/** Three days late, an email is more confusing than useful. */
export const GIVE_UP_MS = 3 * DAY;
/** How long a finished email stays in the list. */
const KEEP_MS = 30 * DAY;

export function outgoingStore(db: () => Db) {
  const before = (now: Date, ms: number) => new Date(now.getTime() - ms).toISOString();
  const claim = async (where: string, params: unknown[], now: Date): Promise<Claimed | null> => {
    const [r] = await db().query<Raw>(
      `update outgoing_emails set state = 'sending', claimed_at = $1::timestamptz, tries = tries + 1
       where id = (select id from outgoing_emails where ${where} for update skip locked limit 1)
       returning id, to_email, subject, body`,
      [now.toISOString(), ...params],
    );
    return r ? { id: r.id, to: r.to_email, subject: r.subject, body: r.body } : null;
  };
  return {
    async gmailOn(): Promise<boolean> {
      const [r] = await db().query<{ gmail_on: boolean }>("select gmail_on from email_settings where id = 1");
      return r?.gmail_on ?? true;
    },
    /** False when it was already that way. */
    async setGmail(on: boolean, now: Date): Promise<boolean> {
      const rows = await db().query(
        `insert into email_settings (id, gmail_on, updated_at) values (1, $1, $2)
         on conflict (id) do update set gmail_on = excluded.gmail_on, updated_at = excluded.updated_at
           where email_settings.gmail_on <> excluded.gmail_on returning id`,
        [on, now.toISOString()],
      );
      return rows.length === 1;
    },

    /** Closes what was cut off or is too late, and clears out what finished long ago. */
    async tidy(now: Date): Promise<void> {
      await db().batch([
        {
          text: `update outgoing_emails set state = 'unsure', why = 'no_answer', done_at = $1::timestamptz
                 where state = 'sending' and claimed_at < $2::timestamptz`,
          params: [now.toISOString(), before(now, STUCK_MS)],
        },
        {
          text: `update outgoing_emails set state = 'failed', why = 'too_old', done_at = $1::timestamptz
                 where state = 'waiting' and created_at < $2::timestamptz`,
          params: [now.toISOString(), before(now, GIVE_UP_MS)],
        },
        {
          text: "delete from outgoing_emails where state not in ('waiting', 'sending') and done_at < $1::timestamptz",
          params: [before(now, KEEP_MS)],
        },
      ]);
    },

    /** Takes the oldest one that is due. Two workers can never take the same one. */
    claimNext: (now: Date) =>
      claim("state = 'waiting' and next_at <= $1::timestamptz order by created_at, id", [], now),
    /** Takes one an admin chose, whether it failed, may have gone, or is waiting. */
    claimOne: (id: string, now: Date) => claim("id = $2 and state in ('waiting', 'failed', 'unsure')", [id], now),

    async sent(id: string, via: MailVia, now: Date): Promise<void> {
      await db().query(
        "update outgoing_emails set state = 'sent', via = $2, why = null, body = null, done_at = $3 where id = $1",
        [id, via, now.toISOString()],
      );
    },
    async stopped(id: string, state: "failed" | "unsure", why: OutgoingWhy, now: Date): Promise<void> {
      await db().query("update outgoing_emails set state = $2, why = $3, done_at = $4 where id = $1", [
        id,
        state,
        why,
        now.toISOString(),
      ]);
    },
    /** Back in the list for later. An old one an admin tried again gets its three days afresh. */
    async wait(id: string, why: OutgoingWhy, nextAt: Date, now: Date): Promise<void> {
      await db().query(
        `update outgoing_emails set state = 'waiting', why = $2, next_at = $3, done_at = null, claimed_at = null,
                created_at = case when created_at < $5::timestamptz then $4::timestamptz else created_at end
         where id = $1`,
        [id, why, nextAt.toISOString(), now.toISOString(), before(now, GIVE_UP_MS)],
      );
    },
    /** Makes everything waiting due now. */
    async hurry(now: Date): Promise<void> {
      await db().query("update outgoing_emails set next_at = $1 where state = 'waiting' and next_at > $1", [
        now.toISOString(),
      ]);
    },
    /** Null when it is no longer there to remove. */
    async remove(id: string, now: Date): Promise<{ to: string } | null> {
      const [r] = await db().query<Raw>(
        `update outgoing_emails set state = 'removed', body = null, done_at = $2
         where id = $1 and state in ('waiting', 'failed', 'unsure') returning to_email`,
        [id, now.toISOString()],
      );
      return r ? { to: r.to_email } : null;
    },

    async counts(now: Date) {
      const [[s], today] = await Promise.all([
        db().query<{ waiting: number; stopped: number; login: number }>(
          `select count(*) filter (where state in ('waiting', 'sending'))::int as waiting,
                  count(*) filter (where state in ('failed', 'unsure'))::int as stopped,
                  count(*) filter (where state = 'waiting' and why = 'gmail_login')::int as login
           from outgoing_emails`,
        ),
        db().query<{ via: MailVia; sent: number }>("select via, sent from email_counts where day = $1::date", [
          now.toISOString().slice(0, 10),
        ]),
      ]);
      const via = (v: MailVia) => Number(today.find((t) => t.via === v)?.sent ?? 0);
      return {
        waiting: Number(s.waiting),
        /** Failed, or may not have gone: these need a person. */
        stopped: Number(s.stopped),
        /** Waiting because Gmail would not accept the app password. */
        login: Number(s.login),
        resend: via("resend"),
        gmail: via("gmail"),
      };
    },

    async search(q: { q?: string; state?: OutgoingState; page: number; pageSize: number }) {
      const params: unknown[] = [];
      const arg = (v: unknown) => `$${params.push(v)}`;
      const where = ["true"];
      if (q.state) where.push(`state = ${arg(q.state)}`);
      if (q.q) {
        const like = arg(`%${q.q.replace(/[\\%_]/g, "\\$&")}%`);
        where.push(`(to_email ilike ${like} or subject ilike ${like})`);
      }
      const clause = where.join(" and ");
      const [count] = await db().query<{ n: number }>(
        `select count(*)::int as n from outgoing_emails where ${clause}`,
        params,
      );
      const rows = await db().query<Raw>(
        `select id, to_email, subject, state, via, why, created_at, next_at, done_at from outgoing_emails
         where ${clause} order by created_at desc, id desc limit ${arg(q.pageSize)} offset ${arg(q.page * q.pageSize)}`,
        params,
      );
      return {
        total: Number(count.n),
        rows: rows.map((r): OutgoingRow => ({
          id: r.id,
          to: r.to_email,
          subject: r.subject,
          state: r.state,
          via: r.via,
          why: r.why,
          createdAt: iso(r.created_at),
          nextAt: iso(r.next_at),
          doneAt: r.done_at ? iso(r.done_at) : null,
        })),
      };
    },
  };
}

export const outgoing = () => outgoingStore(db);
