import { Inject, Injectable } from "@nestjs/common";
import {
  type Page,
  PASS_DAYS,
  type PassDays,
  type PaymentStatus,
  SettleInput,
  type SettleState,
} from "@dosinex/recall";
import {
  AccessInput,
  AI_TASKS,
  type AiTask,
  InviteInput,
  LIMIT_KEYS,
  type LimitKey,
  PaymentsQuery,
  PeopleQuery,
  PERSON_STATUS,
  type PersonStatus,
  RangeQuery,
  type RecallCounts,
  type RecallIncome,
  type RecallPayment,
  type RecallPerson,
  type RecallPersonDetail,
  type RecallSummary,
  type SavedSettings,
  SaveSettingsInput,
} from "@dosinex/recall/admin";
import { countInstalls, type Device } from "@dosinex/recall/install";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { PassesService } from "../passes/passes.service.js";
import { notFound, read } from "../problem.js";
import { Providers } from "../providers.js";
import { readSettings, SettingsService } from "../settings.js";
import { VideosService } from "../videos/videos.service.js";

const TODAY = "(now() at time zone 'utc')::date";
const when = (v: unknown) => (v ? iso(v) : null);
const like = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;

const PERSON = `p.id, p.email, p.name, p.status, p.asked_at, p.created_at, a.id as account_id, a.last_seen_at,
  (select count(*)::int from practices x where x.account_id = a.id and x.created_at >= now() - interval '7 days') as week`;
const FROM = "people p left join accounts a on a.email = p.email and not a.is_demo";
const toPerson = (r: Row): RecallPerson => ({
  id: r.id as string,
  email: r.email as string,
  name: r.name as string,
  status: r.status as PersonStatus,
  askedAt: when(r.asked_at),
  lastSeenAt: when(r.last_seen_at),
  practicesThisWeek: Number(r.week),
});

/**
 * What the Dosinex admin dashboard asks. It counts what people did and never reads what they wrote or said: no query
 * here selects a title, a text, an answer or a card. Demo visitors are left out of every number.
 */
@Injectable()
export class AdminService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(PassesService) private readonly passes: PassesService,
    @Inject(VideosService) private readonly videos: VideosService,
  ) {}

  async people(query: unknown): Promise<Page<RecallPerson>> {
    const { search, status, page, pageSize } = read(PeopleQuery, query);
    const where = "($1 = '' or p.name ilike $2 or p.email ilike $2) and ($3::text is null or p.status = $3)";
    const params = [search, like(search), status ?? null];
    return this.db.system(async (q) => {
      const [c] = await q.query<{ n: number }>(`select count(*)::int as n from people p where ${where}`, params);
      const rows = await q.query(
        `select ${PERSON} from ${FROM} where ${where}
         order by (p.status = 'waiting') desc, (p.status = 'removed'), a.last_seen_at desc nulls last, p.created_at desc, p.id
         limit $4 offset $5`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return {
        items: rows.map(toPerson),
        total: c!.n,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(c!.n / pageSize)),
      };
    });
  }

  counts(): Promise<RecallCounts> {
    return this.db.system(async (q) => {
      const [c] = await q.query<{ waiting: number; failed: number }>(
        `select (select count(*)::int from people where status = 'waiting') as waiting,
                (select count(*)::int from letters where state = 'failed') as failed`,
      );
      return { waiting: c!.waiting, failedEmails: c!.failed };
    });
  }

  private async find(q: Q, id: string) {
    const [r] = await q.query(`select ${PERSON} from ${FROM} where p.id = $1`, [id]);
    if (!r) throw notFound("That person");
    return r;
  }
  person(id: string): Promise<RecallPersonDetail> {
    return this.db.system((q) => this.detail(q, id));
  }
  private async detail(q: Q, id: string): Promise<RecallPersonDetail> {
    const r = await this.find(q, id);
    const [n] = await q.query<{
      items: number;
      cues: number;
      videos: number;
      bytes: number;
      failed: boolean;
      cost: number;
      pass: unknown;
    }>(
      `select (select count(*)::int from items where account_id = $1 and state <> 'removed') as items,
              (select count(*)::int from cues where account_id = $1) as cues,
              (select count(*)::int from videos where account_id = $1 and state = 'kept') as videos,
              (select coalesce(sum(bytes), 0)::float8 from videos where account_id = $1 and state = 'kept') as bytes,
              exists (select 1 from imports where account_id = $1 and status = 'failed') as failed,
              (select max(ends_at) from passes where account_id = $1 and status = 'paid' and ends_at > now()) as pass,
              (select coalesce(sum(cost_micros), 0)::float8 from ai_days
                where account_id = $1 and day >= date_trunc('month', now() at time zone 'utc')::date) as cost`,
      [r.account_id ?? null],
    );
    const used = await q.query<{ what: LimitKey; used: number }>(
      `select what, used from usage_days where account_id = $1 and day = ${TODAY}`,
      [r.account_id ?? null],
    );
    return {
      ...toPerson(r),
      addedAt: iso(r.created_at),
      joined: r.account_id !== null,
      memoryItems: n!.items,
      cueCards: n!.cues,
      onlineVideos: { count: n!.videos, bytes: Number(n!.bytes) },
      sortingFailed: n!.failed,
      passEndsAt: when(n!.pass),
      costThisMonth: Number(n!.cost),
      usedToday: Object.fromEntries(
        LIMIT_KEYS.map((k) => [k, Number(used.find((u) => u.what === k)?.used ?? 0)]),
      ) as Record<LimitKey, number>,
      limits: (await readSettings(q)).settings.limits,
    };
  }

  /** Lets someone in by email. Doing it twice, or for someone who asked or was removed, ends the same way. */
  invite(body: unknown): Promise<RecallPersonDetail> {
    const { email } = read(InviteInput, body);
    return this.db.system(async (q) => {
      const [row] = await q.query<{ id: string }>(
        `insert into people (email, name, status) values ($1, coalesce((select name from accounts where email = $1), ''), 'free')
         on conflict (email) do update set status = 'free' returning id`,
        [email],
      );
      return this.detail(q, row!.id);
    });
  }

  async access(id: string, body: unknown): Promise<RecallPersonDetail | { dismissed: true }> {
    const { to } = read(AccessInput, body);
    return this.db.system(async (q) => {
      if (to === "dismissed") {
        // Only a request can be taken off the list; someone already let in is removed instead.
        const gone = await q.query("delete from people where id = $1 and status = 'waiting' returning id", [id]);
        if (!gone.length) throw notFound("That request");
        return { dismissed: true } as const;
      }
      const [row] = await q.query<{ email: string }>("update people set status = $2 where id = $1 returning email", [
        id,
        to,
      ]);
      if (!row) throw notFound("That person");
      if (to === "removed") await this.endSessions(q, row.email);
      return this.detail(q, id);
    });
  }
  /** Every way in: browsers signed in to Recall, and browser extensions. */
  private async endSessions(q: Q, email: unknown) {
    const theirs = "account_id = (select id from accounts where email = $1 and not is_demo) returning id";
    const sessions = await q.query(`delete from sessions where ${theirs}`, [email]);
    return [...sessions, ...(await q.query(`delete from extension_links where ${theirs}`, [email]))];
  }
  async signOut(id: string): Promise<{ ended: number }> {
    return this.db.system(async (q) => ({
      ended: (await this.endSessions(q, (await this.find(q, id)).email)).length,
    }));
  }
  /** Today's allowance starts again from nothing. */
  async refill(id: string): Promise<RecallPersonDetail> {
    return this.db.system(async (q) => {
      const { account_id } = await this.find(q, id);
      await q.query(`delete from usage_days where account_id = $1 and day = ${TODAY}`, [account_id ?? null]);
      return this.detail(q, id);
    });
  }

  /** Deletes every video they keep online. Copies on their own devices are not touched. */
  async clearVideos(id: string): Promise<RecallPersonDetail> {
    const after = await this.db.system(async (q) => {
      const { account_id } = await this.find(q, id);
      await q.query("delete from videos where account_id = $1", [account_id ?? null]);
      return this.detail(q, id);
    });
    this.videos.tidySoon();
    return after;
  }

  readSettings(): Promise<SavedSettings> {
    return this.settings.read();
  }
  saveSettings(body: unknown): Promise<SavedSettings> {
    const { settings, version } = read(SaveSettingsInput, body);
    return this.settings.save(settings, version);
  }

  async summary(query: unknown): Promise<RecallSummary> {
    const { days } = read(RangeQuery, query);
    // Asked first: it opens its own transaction.
    const claude = await this.providers.claude();
    return this.db.system(async (q) => {
      const { settings } = await readSettings(q);
      const daily = (day: string, value: string, from: string) =>
        q.query<{ ago: number; n: number }>(
          `select (${TODAY} - ${day})::int as ago, ${value}::float8 as n from ${from} and ${day} > ${TODAY} - $1::int group by 1`,
          [days * 2],
        );
      const at = "(x.created_at at time zone 'utc')::date";
      const real = "join accounts a on a.id = x.account_id and not a.is_demo";
      const answers = await daily(at, "count(*)", `answers x ${real} where true`);
      const practices = await daily(at, "count(*)", `practices x ${real} where true`);
      const cost = await daily("x.day", "sum(x.cost_micros)", "ai_days x where true");
      const split = (rows: { ago: number; n: number }[]) => {
        const byDay = Array.from({ length: days }, () => 0);
        let before = 0;
        for (const r of rows) {
          if (r.ago < 0) continue;
          if (r.ago < days) byDay[days - 1 - r.ago] = Number(r.n);
          else before += Number(r.n);
        }
        return { byDay, before };
      };
      const done = split(practices);
      const tasks = await q.query<{ task: AiTask; n: number }>(
        `select task, sum(cost_micros)::float8 as n from ai_days where day > ${TODAY} - $1::int group by task`,
        [days],
      );
      const status = await q.query<{ status: PersonStatus; n: number }>(
        "select status, count(*)::int as n from people group by status",
      );
      const [one] = await q.query<{
        active: number;
        today: string;
        ai: unknown;
        cvs: unknown;
        videos: number;
        failed_emails: number;
        bytes: number;
      }>(
        `select (select count(distinct x.account_id)::int from (
                   select account_id, created_at from answers union all select account_id, created_at from practices) x
                   ${real} where ${at} > ${TODAY} - $1::int) as active,
                ${TODAY}::text as today,
                (select max(last_at) from ai_days) as ai,
                (select count(*)::int from videos where state = 'kept') as videos,
                (select count(*)::int from letters where state = 'failed') as failed_emails,
                (select coalesce(sum(bytes), 0)::float8 from videos where state = 'kept') as bytes,
                (select max(x.synced_at) from shares x ${real}) as cvs`,
        [days],
      );
      const top = await q.query(
        `select ${PERSON}, t.cost from (
           select account_id, sum(cost_micros)::float8 as cost from ai_days
           where account_id is not null and day >= date_trunc('month', now() at time zone 'utc')::date group by account_id) t
         join accounts a on a.id = t.account_id join people p on p.email = a.email order by t.cost desc, p.id limit 5`,
      );
      const waiting = await q.query(
        "select id, name, email, asked_at, created_at from people where status = 'waiting' order by asked_at desc nulls last limit 5",
      );
      const failed = await q.query(
        `select p.id, p.name, p.email from ${FROM} where exists (select 1 from imports i where i.account_id = a.id and i.status = 'failed')
         order by p.created_at desc limit 5`,
      );
      const installs = await q.query<{ device: Device; n: number; week: number }>(
        `select device, count(*)::int as n, (count(*) filter (where created_at > now() - interval '7 days'))::int as week
           from app_installs group by device`,
      );
      const who = (r: Row) => ({ id: r.id as string, name: r.name as string, email: r.email as string });
      return {
        days,
        today: one!.today,
        people: Object.fromEntries(
          PERSON_STATUS.map((s) => [s, status.find((x) => x.status === s)?.n ?? 0]),
        ) as RecallSummary["people"],
        activePeople: one!.active,
        answers: split(answers),
        practices: { total: done.byDay.reduce((a, b) => a + b, 0), before: done.before },
        cost: {
          ...split(cost),
          byTask: Object.fromEntries(
            AI_TASKS.map((t) => [t, Number(tasks.find((x) => x.task === t)?.n ?? 0)]),
          ) as Record<AiTask, number>,
        },
        month: { cost: claude.monthCost, cap: settings.monthlyCapCents * 10_000 },
        highestCost: top.map((r) => ({ ...who(r), practicesThisWeek: Number(r.week), cost: Number(r.cost) })),
        waiting: waiting.map((r) => ({ ...who(r), askedAt: iso(r.asked_at ?? r.created_at) })),
        sortingFailed: failed.map(who),
        claude: { state: claude.state, lastAt: when(one!.ai) },
        cvs: { on: settings.features.cvs, lastAt: when(one!.cvs) },
        storage: {
          ready: this.providers.videos({ isDemo: false }) !== null,
          videos: one!.videos,
          bytes: Number(one!.bytes),
        },
        failedEmails: one!.failed_emails,
        installs: countInstalls(installs),
      };
    });
  }

  /** Only real, paid passes: no demo, nothing unfinished, and nothing a person still has to look at. */
  income(query: unknown): Promise<RecallIncome> {
    const { days } = read(RangeQuery, query);
    return this.db.system(async (q) => {
      const { settings } = await readSettings(q);
      const sold = "status = 'paid' and reference like 'rcl\\_%'";
      const day = "(settled_at at time zone 'utc')::date";
      const rows = await q.query<{ ago: number; days: PassDays; n: number; kobo: number }>(
        `select (${TODAY} - ${day})::int as ago, days, count(*)::int as n, sum(amount_kobo)::float8 as kobo
           from passes where ${sold} and ${day} > ${TODAY} - $1::int group by 1, 2`,
        [days * 2],
      );
      const [one] = await q.query<{ today: string; buyers: number; active: number }>(
        `select ${TODAY}::text as today,
                (select count(distinct account_id)::int from passes where ${sold} and ${day} > ${TODAY} - $1::int) as buyers,
                (select count(distinct account_id)::int from passes where ${sold} and ends_at > now()) as active`,
        [days],
      );
      const byDay = Array.from({ length: days }, () => 0);
      const byPass = Object.fromEntries(PASS_DAYS.map((d) => [d, { sold: 0, kobo: 0 }])) as RecallIncome["byPass"];
      let before = 0;
      for (const r of rows) {
        if (r.ago < days) {
          byDay[days - 1 - Math.max(0, r.ago)]! += Number(r.kobo);
          byPass[r.days].sold += r.n;
          byPass[r.days].kobo += Number(r.kobo);
        } else before += Number(r.kobo);
      }
      return {
        days,
        today: one!.today,
        byDay,
        before,
        byPass,
        buyers: one!.buyers,
        activePasses: one!.active,
        selling: settings.features.passes,
      };
    });
  }

  payments(query: unknown): Promise<Page<RecallPayment>> {
    const { search, status, days, page, pageSize } = read(PaymentsQuery, query);
    const from = `passes x left join accounts a on a.id = x.account_id left join people p on p.email = a.email
      where x.reference like 'rcl\\_%' and ($1 = '' or a.name ilike $2 or a.email ilike $2 or x.reference ilike $2)
        and ($3::text is null or x.status = $3) and ($4::int is null or x.days = $4)`;
    const params = [search, like(search), status ?? null, days ?? null];
    return this.db.system(async (q) => {
      const [c] = await q.query<{ n: number }>(`select count(*)::int as n from ${from}`, params);
      const rows = await q.query(
        `select x.*, p.id as person, a.name, a.email from ${from} order by x.created_at desc, x.id limit $5 offset $6`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return {
        items: rows.map((r) => ({
          reference: r.reference as string,
          days: r.days as PassDays,
          amountKobo: Number(r.amount_kobo),
          status: r.status as PaymentStatus,
          createdAt: iso(r.created_at),
          person: r.person ? { id: r.person as string, name: r.name as string, email: r.email as string } : null,
        })),
        total: c!.n,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(c!.n / pageSize)),
      };
    });
  }
  async checkPayment(body: unknown): Promise<SettleState> {
    const said = await this.passes.settle(read(SettleInput, body).reference);
    if (!said) throw notFound("That payment");
    return said;
  }
}
