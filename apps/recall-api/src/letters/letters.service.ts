import { Inject, Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { Page } from "@dosinex/recall";
import { type EmailKind, EmailsQuery, type EmailState, type EmailWhy, type RecallEmail } from "@dosinex/recall/admin";
import { ENV, type Env } from "../config/config.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { DOSINEX, type DosinexPort } from "../dosinex/dosinex.port.js";
import { everyHour, OneTimer } from "../hourly.js";
import { shareToken } from "../hours/link.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { readSettings } from "../settings.js";

const AT_ONCE = 20;
/** The email service remembers an id for a day. Past this, asking again could send the same email twice. */
const GIVE_UP = "20 hours";
/** Longer than any one try takes, so two servers never hold the same letter. */
const TRY_AGAIN = "5 minutes";
/** How soon to look again when something was due but could not be taken just now. */
const AGAIN_SOON_MS = 15_000;

/**
 * Emails to people. A letter is written in the same transaction as what it is about, and sent after that is saved, so
 * a failure here never undoes a payment or a sign-in. The demo's made-up person is never written to.
 */
@Injectable()
export class LettersService implements OnApplicationBootstrap, OnApplicationShutdown {
  private round: { stop(): void } | undefined;
  /** One timer for the next letter that is waiting to be tried again. */
  private readonly retry = new OneTimer(() => this.sendSoon());
  private timed = false;
  private running: Promise<unknown> = Promise.resolve();
  private closing = false;
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(DOSINEX) private readonly dosinex: DosinexPort,
    @Inject(ENV) private readonly env: Env,
  ) {}
  onApplicationBootstrap() {
    if (this.env.NODE_ENV === "test") return;
    this.start();
  }
  async onApplicationShutdown() {
    this.closing = true;
    this.stop();
    await this.running;
  }
  /**
   * Nothing polls. A letter goes out right after what it is about is saved; one that could not go sets a timer for its
   * next try; and the hourly round, on the same clock as the other backups, writes pass reminders and catches the rest.
   */
  start() {
    this.timed = true;
    this.round ??= everyHour(() => this.sendSoon());
  }
  stop() {
    this.timed = false;
    this.round?.stop();
    this.round = undefined;
    this.retry.clear();
  }
  /** Milliseconds until the retry timer fires, or null. For tests. */
  retryIn(): number | null {
    return this.retry.left();
  }

  /** Once for each account, kind and ref. A welcome is only for someone who joined lately. */
  async write(q: Q, accountId: string, kind: EmailKind, ref = "", facts: object = {}): Promise<void> {
    if (!(await readSettings(q)).settings.features.emails) return;
    await q.query(
      `insert into letters (account_id, kind, ref, facts)
         select id, $2::text, $3, $4::jsonb from accounts
          where id = $1 and not is_demo and ($2::text <> 'welcome' or created_at > now() - interval '30 days')
       on conflict (account_id, kind, ref) do nothing`,
      [accountId, kind, ref, JSON.stringify(facts)],
    );
  }

  /**
   * Passes about to end: three days before for the long ones, one day for a week. Not for a one-day pass, whose receipt
   * has just arrived, for people who need no pass, or while nobody can buy another. More time moves the end, and with
   * it the reminder.
   */
  private async writeEndings(q: Q): Promise<void> {
    const { features } = (await readSettings(q)).settings;
    if (!features.emails || !features.passes) return;
    await q.query(
      `insert into letters (account_id, kind, ref, facts)
         select e.account_id, 'ending', extract(epoch from e.ends_at)::bigint::text,
                jsonb_build_object('endsAt', to_char(e.ends_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
           from (select distinct on (account_id) account_id, starts_at, ends_at, days, given from passes
                  where status = 'paid' and account_id is not null order by account_id, ends_at desc) e
           join accounts a on a.id = e.account_id left join people p on p.email = a.email
          where not a.is_demo and coalesce(p.status, 'member') = 'member' and e.days > 1 and e.ends_at > now()
            and (not e.given or e.ends_at - e.starts_at > interval '4 days')
            and e.ends_at <= now() + make_interval(days => case when e.days >= 30 then 3 else 1 end)
       on conflict (account_id, kind, ref) do nothing`,
    );
  }

  /** After the person's own work is done. What does not go out now gets a timer for its next try. */
  sendSoon(): void {
    if (this.closing) return;
    this.running = this.running
      .then(() => this.sendDue())
      .then(() => (this.timed ? this.planRetry() : undefined))
      .catch((err: unknown) => console.error("[emails]", err instanceof Error ? err.message : "unknown"));
  }

  /** Everything that is due, or only the one named. */
  async sendDue(only?: string): Promise<{ sent: number }> {
    const due = await this.db.system(async (q) => {
      if (!only) await this.writeEndings(q);
      if (!(await readSettings(q)).settings.features.emails) return [];
      await q.query(
        `update letters set state = 'failed', why = 'unsure', done_at = now()
          where state = 'waiting' and first_try_at < now() - interval '${GIVE_UP}'`,
      );
      return q.query<{ id: string; kind: EmailKind; facts: Record<string, unknown>; email: string; name: string }>(
        `with mine as (
           update letters set last_try_at = now(), first_try_at = coalesce(first_try_at, now())
            where id in (select id from letters where state = 'waiting' and ($1::uuid is null or id = $1)
                           and (last_try_at is null or last_try_at < now() - interval '${TRY_AGAIN}')
                         order by last_try_at nulls first, created_at limit ${AT_ONCE} for update skip locked)
           returning id, account_id, kind, facts)
         select m.id, m.kind, m.facts, a.email, a.name from mine m join accounts a on a.id = m.account_id`,
        [only ?? null],
      );
    });
    let sent = 0;
    let silent = 0;
    for (const { id, kind, facts, email, name } of due) {
      let said;
      try {
        said =
          kind === "shared"
            ? await this.invite(id, facts)
            : await this.dosinex.letter(email, { ...facts, id, kind, name });
      } catch (err) {
        // It may have gone out. It stays waiting, and the next round asks with the same id.
        console.error(`[emails] ${kind} is unconfirmed:`, err instanceof Error ? err.message.slice(0, 120) : "unknown");
        // Twice in a row means the other side is away, and each try can take a minute.
        if (++silent === 2) break;
        continue;
      }
      silent = 0;
      if (said === "sent") sent++;
      await this.db.system((q) =>
        q.query("update letters set state = $2, why = $3, done_at = now() where id = $1 and state = 'waiting'", [
          id,
          said === "sent" ? "sent" : "failed",
          said === "sent" ? null : said,
        ]),
      );
    }
    return { sent };
  }

  /** Asked straight after a round, so it never wakes the database by itself. */
  private async planRetry(): Promise<void> {
    const due = await this.db.system(async (q) => {
      // While emails are off nothing can go, so there is nothing to wait for.
      if (!(await readSettings(q)).settings.features.emails) return null;
      const [row] = await q.query<{ ms: number | null }>(
        `select (extract(epoch from (min(coalesce(last_try_at + interval '${TRY_AGAIN}', now())) - now())) * 1000)::float8 as ms
           from letters where state = 'waiting'`,
      );
      return row?.ms ?? null;
    });
    // Still due straight after a round means more than one round's worth, or another server holds it.
    if (due != null && this.timed) this.retry.set(due > 0 ? due + 1_000 : AGAIN_SOON_MS);
  }

  /** The link is worked out at the last moment and never written down. It goes to the address the owner typed. */
  private async invite(id: string, facts: Record<string, unknown>) {
    const { to, share, guest, ...rest } = facts as { to: string; share: string; guest: string };
    const [s] = await this.db.system((q) =>
      q.query<{ version: number }>(
        "select version from shared_hours where id = $1 and accepted_at is null and stopped_at is null and expires_at > now()",
        [share],
      ),
    );
    // Used, stopped or run out in the meantime: an email with a dead link helps nobody.
    if (!s) return "refused" as const;
    const token = shareToken(this.env.RECALL_WEB_SECRET, share, Number(s.version));
    return this.dosinex.letter(to, { ...rest, name: guest, token, id, kind: "shared" });
  }

  // ── For the admin dashboard ───────────────────────────────────────────────
  async list(query: unknown): Promise<Page<RecallEmail>> {
    const { search, state, kind, page, pageSize } = read(EmailsQuery, query);
    const from = `letters l join accounts a on a.id = l.account_id join people p on p.email = a.email
      where ($1 = '' or a.name ilike $2 or a.email ilike $2) and ($3::text is null or l.state = $3) and ($4::text is null or l.kind = $4)`;
    const params = [search, `%${search.replace(/[\\%_]/g, "\\$&")}%`, state ?? null, kind ?? null];
    return this.db.system(async (q) => {
      const [c] = await q.query<{ n: number }>(`select count(*)::int as n from ${from}`, params);
      const rows = await q.query(
        `select l.*, p.id as person_id, a.name, a.email from ${from} order by l.created_at desc, l.id limit $5 offset $6`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return {
        items: rows.map(toEmail),
        total: c!.n,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(c!.n / pageSize)),
      };
    });
  }
  /** Sends one that failed again, as a new email. Pressing twice sends one. */
  async again(id: string): Promise<{ state: EmailState }> {
    const [row] = await this.db.system(async (q) => {
      if (!(await readSettings(q)).settings.features.emails)
        throw new ApiProblem(
          409,
          "OFF",
          "Emails to people are switched off. Switch them on in Plans & features first.",
        );
      return q.query<{ id: string }>(
        `update letters set id = gen_random_uuid(), state = 'waiting', why = null, done_at = null, first_try_at = null, last_try_at = null
          where id = $1 and state = 'failed' returning id`,
        [id],
      );
    });
    if (!row) throw notFound("That email");
    await this.sendDue(row.id);
    const [now] = await this.db.system((q) =>
      q.query<{ state: EmailState }>("select state from letters where id = $1", [row.id]),
    );
    return { state: now?.state ?? "failed" };
  }
}

const toEmail = (r: Row): RecallEmail => ({
  id: r.id as string,
  kind: r.kind as EmailKind,
  state: r.state as EmailState,
  why: r.why as EmailWhy | null,
  createdAt: iso(r.created_at),
  doneAt: r.done_at ? iso(r.done_at) : null,
  person: { id: r.person_id as string, name: r.name as string, email: r.email as string },
  ...(r.kind === "shared" && { to: (r.facts as { to: string }).to }),
});
