import { Inject, Injectable } from "@nestjs/common";
import {
  type Page,
  PASS_DAYS,
  receiptNo,
  type PassDays,
  passTier,
  type PaymentStatus,
  SettleInput,
  type SettleState,
} from "@dosinex/recall";
import {
  AccessInput,
  AI_TASKS,
  ANSWER_CHOICE,
  type TriedAnswer,
  TryAnswerInput,
  GivePassInput,
  type AiTask,
  InviteInput,
  LIMIT_KEYS,
  type LimitKey,
  modelName,
  PaymentsQuery,
  PeopleQuery,
  PERSON_STATUS,
  type PersonStatus,
  RangeQuery,
  type ListeningTrouble,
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
import { ApiProblem, notFound, read } from "../problem.js";
import { Providers } from "../providers.js";
import { readSettings, SettingsService } from "../settings.js";
import { VideosService } from "../videos/videos.service.js";

/** Counted for the business, not for a person. */
const NOBODY = "00000000-0000-0000-0000-000000000000";
/** Who a trial answers for: made up, with one story, so an answer can draw on something. */
const TRIAL = {
  kind: "interview" as const,
  title: "Senior software engineer",
  company: "",
  about: "",
  items: [
    {
      id: "00000000-0000-4000-8000-000000000001",
      kind: "story" as const,
      title: "Payouts that ran twice",
      body: "The payout job restarted halfway and sent 312 payouts again. I stopped the queue, gave every payout its own key so it can only go out once, and wrote a check that runs each night. It has not happened again.",
      organisation: "A payments company",
      period: "2024",
    },
  ],
};
const TODAY = "(now() at time zone 'utc')::date";
const when = (v: unknown) => (v ? iso(v) : null);
const like = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;

const PERSON = `r.best, r.given, p.id, p.email, p.name, p.status, p.created_at, a.id as account_id, a.last_seen_at,
  (select count(*)::int from practices x where x.account_id = a.id and x.created_at >= now() - interval '7 days') as week`;
/** The best pass that runs now, for everyone who has one. PERSON reads it, so every list of people joins it. */
const PASS_NOW = `left join lateral (select max(x.days) filter (where x.days <= 30) as best, bool_or(x.given) as given from passes x
    where x.account_id = a.id and x.status = 'paid' and x.starts_at <= now() and x.ends_at > now()) r on true`;
const FROM = `people p left join accounts a on a.email = p.email and not a.is_demo ${PASS_NOW}`;
const toPerson = (r: Row): RecallPerson => ({
  id: r.id as string,
  email: r.email as string,
  name: r.name as string,
  status: r.status as PersonStatus,
  lastSeenAt: when(r.last_seen_at),
  practicesThisWeek: Number(r.week),
  tier: r.best ? passTier(Number(r.best)) : null,
  given: r.given === true,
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
    const { search, status, pass, page, pageSize } = read(PeopleQuery, query);
    const where = `($1 = '' or p.name ilike $2 or p.email ilike $2) and ($3::text is null or p.status = $3)
      and ($4::text is null or ($4 = 'given' and r.given) or r.best = $5::int)`;
    const days = pass && pass !== "given" ? { bronze: 1, silver: 7, gold: 30 }[pass] : null;
    const params = [search, like(search), status ?? null, pass ?? null, days];
    return this.db.system(async (q) => {
      const [c] = await q.query<{ n: number }>(`select count(*)::int as n from ${FROM} where ${where}`, params);
      const rows = await q.query(
        `select ${PERSON} from ${FROM} where ${where}
         order by (p.status = 'removed'), a.last_seen_at desc nulls last, p.created_at desc, p.id
         limit $6 offset $7`,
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
      const [c] = await q.query<{ failed: number }>(
        "select count(*)::int as failed from letters where state = 'failed'",
      );
      return { failedEmails: c!.failed, listening: await this.listening(q) };
    });
  }
  private async listening(q: Q): Promise<ListeningTrouble | null> {
    const rows = await q.query<{ why: string; people: number; last_at: Date }>(
      `select why, (count(*) over ())::int as people, last_at from listening_trouble
        where last_at > now() - interval '1 day' order by last_at desc limit 1`,
    );
    const r = rows[0];
    return r ? { why: r.why, people: r.people, lastAt: r.last_at.toISOString() } : null;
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
      cvs: number;
      cues: number;
      videos: number;
      downloads: number;
      bytes: number;
      failed: boolean;
      cost: number;
      pass: unknown;
    }>(
      `select (select count(*)::int from items where account_id = $1 and state <> 'removed') as items,
              (select count(*)::int from cues where account_id = $1) as cues,
              (select count(*)::int from cvs where account_id = $1) as cvs,
              (select count(*)::int from videos where account_id = $1 and state = 'kept') as videos,
              (select count(*)::int from video_downloads where account_id = $1) as downloads,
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
    const passes = await q.query(
      `select x.*, coalesce(sum(u.seconds + u.extra_seconds), 0)::int as used,
              (count(u.id) filter (where u.what = 'practice'))::int as did
         from passes x left join pass_uses u on u.pass_id = x.id
        where x.account_id = $1 and x.status = 'paid' and x.starts_at <= now() and x.ends_at > now()
        group by x.id order by x.ends_at, x.id`,
      [r.account_id ?? null],
    );
    return {
      ...toPerson(r),
      passes: passes.map((x) => ({
        id: x.id as string,
        days: x.days as PassDays,
        given: x.given as boolean,
        note: x.given_note as string,
        startedAt: iso(x.starts_at),
        endsAt: iso(x.ends_at),
        liveSeconds: Number(x.live_seconds),
        usedSeconds: Number(x.used),
        practices: Number(x.practices),
        practicesUsed: Number(x.did),
        screenshots: x.screenshots as number | null,
        screenshotsUsed: Number(x.screenshots_used),
      })),
      addedAt: iso(r.created_at),
      joined: r.account_id !== null,
      memoryItems: n!.items,
      savedCvs: n!.cvs,
      cueCards: n!.cues,
      onlineVideos: { count: n!.videos, bytes: Number(n!.bytes) },
      videoDownloads: n!.downloads,
      sortingFailed: n!.failed,
      passEndsAt: when(n!.pass),
      costThisMonth: Number(n!.cost),
      usedToday: Object.fromEntries(
        LIMIT_KEYS.map((k) => [k, Number(used.find((u) => u.what === k)?.used ?? 0)]),
      ) as Record<LimitKey, number>,
      limits: (await readSettings(q)).settings.limits,
    };
  }

  /** Gives someone Recall without a pass, by email. Doing it twice, or for someone removed, ends the same way. */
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

  async access(id: string, body: unknown): Promise<RecallPersonDetail> {
    const { to } = read(AccessInput, body);
    return this.db.system(async (q) => {
      const [row] = await q.query<{ email: string }>("update people set status = $2 where id = $1 returning email", [
        id,
        to,
      ]);
      if (!row) throw notFound("That person");
      if (to === "removed") await this.endSessions(q, row.email);
      return this.detail(q, id);
    });
  }
  /** Gives someone a pass of their own, whether passes are on sale or not. */
  async givePass(id: string, body: unknown): Promise<RecallPersonDetail> {
    const input = read(GivePassInput, body);
    const who = await this.db.system((q) => this.find(q, id));
    if (who.status === "removed")
      throw new ApiProblem(409, "REMOVED", "They cannot open Recall now. Give their access back first.");
    if (!who.account_id)
      throw new ApiProblem(
        409,
        "NOT_JOINED",
        "They have not opened Recall yet. Ask them to sign in once, then try again.",
      );
    await this.passes.give(who.account_id as string, input);
    return this.person(id);
  }
  /** Ends a given pass early. One that was paid for cannot be ended here. */
  async endPass(id: string, passId: string): Promise<RecallPersonDetail> {
    const who = await this.db.system((q) => this.find(q, id));
    if (!who.account_id || !(await this.passes.endGiven(who.account_id as string, passId))) throw notFound("That pass");
    return this.person(id);
  }
  private async endSessions(q: Q, email: unknown) {
    return q.query(
      "delete from sessions where account_id = (select id from accounts where email = $1 and not is_demo) returning id",
      [email],
    );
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

  /** One question to the AI of a choice, answered by the same rules as on a call. Counts towards the monthly limit. */
  async tryAnswer(body: unknown): Promise<TriedAnswer> {
    const { choice, question } = read(TryAnswerInput, body);
    const by = ANSWER_CHOICE[choice].questions;
    const { state } = await this.providers.claude();
    if (state !== "on")
      throw new ApiProblem(
        409,
        "AI_OFF",
        {
          off: "Claude is switched off for Recall. Switch it on under Prices and features first.",
          limit: "This month's money for Claude is used up, so nothing can be tried until it is raised.",
          no_key: "This server has no key for Claude, so there is nothing to try here.",
        }[state],
      );
    let costMicros = 0;
    const brain = await this.providers.brain({ id: NOBODY, isDemo: false }, (micros) => (costMicros += micros));
    const began = Date.now();
    let firstMs = 0;
    const help = await brain
      .help({ ...TRIAL, lines: [{ who: "them", text: question }], asked: true, by, only: true }, (part) => {
        if (part.say) firstMs ||= Date.now() - began;
      })
      .catch((err: unknown) => {
        console.error("[admin] the AI did not answer a trial:", err instanceof Error ? err.name : "unknown");
        throw new ApiProblem(422, "NO_ANSWER", "That AI did not answer just now. Try again in a minute.");
      });
    if (!help?.say) throw new ApiProblem(422, "NO_ANSWER", "It found nothing to answer there. Ask it another way.");
    const allMs = Date.now() - began;
    return { say: help.say, model: modelName(by), firstMs: firstMs || allMs, allMs, costMicros };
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
         join accounts a on a.id = t.account_id join people p on p.email = a.email ${PASS_NOW} order by t.cost desc, p.id limit 5`,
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
        sortingFailed: failed.map(who),
        claude: { state: claude.state, lastAt: when(one!.ai) },
        cvs: { on: settings.features.cvs, lastAt: when(one!.cvs) },
        storage: {
          ready: this.providers.videos({ isDemo: false }) !== null,
          videos: one!.videos,
          bytes: Number(one!.bytes),
        },
        failedEmails: one!.failed_emails,
        listening: await this.listening(q),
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
      where x.reference like 'rcl\\_%' and ($1 = '' or a.name ilike $2 or a.email ilike $2 or x.reference ilike $2
             or 'RCL-' || lpad(x.receipt_no::text, 6, '0') ilike $2)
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
          receiptNo: r.receipt_no === null ? null : receiptNo(Number(r.receipt_no)),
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
