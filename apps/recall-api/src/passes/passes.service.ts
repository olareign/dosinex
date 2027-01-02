import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  BuyInput,
  MyPaymentsQuery,
  type Page,
  PASS_DAYS,
  passName,
  type PassReceipt,
  type PaymentSort,
  receiptNo,
  type PassDays,
  type PassNow,
  type PassPayment,
  type PaymentStatus,
  type Plan,
  type PlanAccess,
  type PlanNow,
  SettleInput,
  type SettleState,
  passTier,
  type VideoAllowance,
  VIDEO_LONGEST_MINUTES,
} from "@dosinex/recall";
import { type GivePassInput, type PassSold, passesOnSale } from "@dosinex/recall/admin";
import type { Account } from "../auth/auth.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { LettersService } from "../letters/letters.service.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { Providers } from "../providers.js";
import { readSettings } from "../settings.js";

type Who = Pick<Account, "id" | "isDemo" | "tester">;
/** Less than this is not worth starting a call for. */
const LEAST_CALL = 60;

/** One change to a person's allowance at a time, so two presses at once cannot both take the last one. */
export const oneAtATime = (q: Q, accountId: string) =>
  q.query("select pg_advisory_xact_lock(hashtextextended('recall-pass:' || $1, 0))", [accountId]);

/** Whether this person's use is counted. A demo always is, so it shows the whole product. */
async function counted(q: Q, me: Who): Promise<boolean> {
  return me.isDemo || (!me.tester && (await readSettings(q)).settings.features.passes);
}

/** Seconds of a pass `p` that others hold: joined, waiting for their link to be used, or used before sharing stopped. */
export const GIVEN = `coalesce((select sum(s.seconds) from shared_hours s where s.pass_id = p.id
  and (s.accepted_at is not null or (s.stopped_at is null and s.expires_at > now()))), 0)::int as given`;
type Active = {
  id: string;
  /** Hours someone else gave, which hold live time and no practices. */
  share: string | null;
  /** Which pass it is a copy of. Null for shared hours. */
  days: number | null;
  given_by_admin: boolean;
  ends_at: unknown;
  practices: number;
  live: number;
  did: number;
  talked: number;
};
/**
 * The passes that run now, the one that ends first at the front, with what was used from each. A pass that ends in the
 * middle of a call still covers that call (`callId`): nobody loses their help halfway through an interview. Hours given
 * away are not the owner's to use, and hours received count like a pass of one's own.
 */
async function active(q: Q, accountId: string, callId?: string): Promise<Active[]> {
  const rows = await q.query<Active & { given: number }>(
    `select p.id, null as share, p.days, p.given as given_by_admin, p.ends_at, p.practices, p.live_seconds as live, ${GIVEN},
            (count(u.id) filter (where u.what = 'practice'))::int as did, coalesce(sum(u.seconds + u.extra_seconds), 0)::int as talked
       from passes p left join pass_uses u on u.pass_id = p.id and u.share_id is null
      where p.account_id = $1 and p.status = 'paid' and p.starts_at <= now()
        and (p.ends_at > now() or p.id = (select c.pass_id from pass_uses c where c.account_id = $1 and c.what = 'call'
               and c.ref = $2 and c.created_at > now() - interval '6 hours'))
      group by p.id order by p.ends_at, p.id`,
    [accountId, callId ?? null],
  );
  const got = await q.query<Active>(
    `select s.pass_id as id, s.id as share, null::int as days, false as given_by_admin, s.ends_at, 0 as practices, s.seconds as live, 0 as did,
            coalesce((select sum(u.seconds + u.extra_seconds) from pass_uses u where u.share_id = s.id), 0)::int as talked
       from shared_hours s
      where s.guest_id = $1 and s.stopped_at is null
        and (s.ends_at > now() or s.id = (select c.share_id from pass_uses c where c.account_id = $1 and c.what = 'call'
               and c.ref = $2 and c.created_at > now() - interval '6 hours'))
      order by s.ends_at, s.id`,
    [accountId, callId ?? null],
  );
  return [...rows.map(({ given, ...r }) => ({ ...r, live: Math.max(0, Number(r.live) - Number(given)) })), ...got].sort(
    (a, b) => new Date(a.ends_at as string).getTime() - new Date(b.ends_at as string).getTime(),
  );
}
function together(list: Active[]): PassNow | null {
  if (!list.length) return null;
  const sum = (f: (a: Active) => number) => list.reduce((n, a) => n + Number(f(a)), 0);
  const practices = sum((a) => a.practices);
  const live = sum((a) => a.live);
  // Longest first.
  const best = list
    .filter((a) => a.days !== null)
    .sort((a, b) => Number(!!passTier(b.days!)) - Number(!!passTier(a.days!)) || b.days! - a.days!)[0];
  return {
    tier: best ? passTier(best.days!) : null,
    given: best?.given_by_admin ?? false,
    endsAt: iso(list.at(-1)!.ends_at),
    practices,
    practicesLeft: Math.max(0, practices - sum((a) => a.did)),
    liveSeconds: live,
    liveSecondsLeft: Math.max(0, live - sum((a) => a.talked)),
  };
}
/** Free screenshots left, on every pass that gives them together. Null when a pass from before they were counted runs. */
async function screenshotsNow(q: Q, minutes: number): Promise<PassNow["screenshots"]> {
  const rows = await q.query<{ free: number | null; used: number }>("select free, used from my_screenshots()");
  if (!rows.length || rows.some((r) => r.free === null)) return null;
  const of = rows.reduce((n, r) => n + Number(r.free), 0);
  return { left: rows.reduce((n, r) => n + Math.max(0, Number(r.free) - Number(r.used)), 0), of, minutes };
}
/** Free practices for everyone. An admin sets how many. */
async function freeLeft(q: Q, accountId: string): Promise<number> {
  const { freePractices } = (await readSettings(q)).settings;
  const [r] = await q.query<{ n: number }>(
    "select count(*)::int as n from pass_uses where account_id = $1 and pass_id is null",
    [accountId],
  );
  return Math.max(0, freePractices - r!.n);
}

/** What this person has now, in the few words every page shows. */
export async function planNow(q: Q, me: Who): Promise<PlanNow> {
  const { settings } = await readSettings(q);
  const on = settings.features.passes;
  const now = together(await active(q, me.id));
  const pass = now && { ...now, screenshots: await screenshotsNow(q, settings.screenshotMinutes) };
  const access: PlanAccess = me.isDemo ? "pass" : me.tester ? "tester" : !on ? "open" : pass ? "pass" : "free";
  const [total] = await q.query<{ used: number }>(
    "select coalesce(sum(seconds), 0)::int as used from calls where account_id = $1 and not sample",
    [me.id],
  );
  return { access, selling: on || me.isDemo, pass, usedSeconds: total!.used };
}

/**
 * What this person can do with video, and which pass pays for the next download. Only passes of their own count: shared
 * hours are live time. With several, downloads add up, and the longest length and the largest space win.
 */
export async function videoNow(q: Q, me: Who): Promise<VideoAllowance & { from: string | null }> {
  const { settings } = await readSettings(q);
  const month = settings.passes[2];
  const [used] = await q.query<{ bytes: string }>(
    `select coalesce(sum(bytes), 0)::text as bytes from videos
      where account_id = $1 and (state = 'kept' or created_at > now() - interval '1 hour')`,
    [me.id],
  );
  const space = (mb: number) => ({ usedBytes: Number(used!.bytes), ofBytes: mb * 1_000_000 });
  // The demo shows the counts of its made-up pass.
  if (!me.isDemo && !(await counted(q, me)))
    return { minutes: VIDEO_LONGEST_MINUTES, downloads: null, space: space(month.videoSpaceMb), from: null };
  const rows = await q.query<{
    id: string;
    days: number;
    m: number | null;
    d: number | null;
    s: number | null;
    n: number;
  }>(
    `select p.id, p.days, p.video_minutes as m, p.video_downloads as d, p.video_space_mb as s,
            (select count(*) from video_downloads v where v.pass_id = p.id)::int as n
       from passes p where p.account_id = $1 and p.status = 'paid' and p.starts_at <= now() and p.ends_at > now()
      order by p.ends_at, p.id`,
    [me.id],
  );
  const passes = rows.map((r) => {
    const sold = settings.passes.find((p) => p.days === r.days) ?? month;
    const of = r.d ?? sold.videoDownloads;
    return {
      id: r.id,
      minutes: r.m ?? sold.videoMinutes,
      mb: r.s ?? sold.videoSpaceMb,
      of,
      left: Math.max(0, of - r.n),
    };
  });
  const [free] = await q.query<{ n: number }>(
    "select count(*)::int as n from video_downloads where account_id = $1 and pass_id is null and counted",
    [me.id],
  );
  const freeLeft = Math.max(0, settings.freeVideo.videoDownloads - free!.n);
  const sum = (f: (p: (typeof passes)[number]) => number) => passes.reduce((n, p) => n + f(p), 0);
  return {
    minutes: Math.max(settings.freeVideo.videoMinutes, ...passes.map((p) => p.minutes)),
    downloads: passes.length
      ? { left: sum((p) => p.left), of: sum((p) => p.of) }
      : { left: freeLeft, of: settings.freeVideo.videoDownloads },
    space: space(Math.max(settings.freeVideo.videoSpaceMb, ...passes.map((p) => p.mb))),
    from: passes.find((p) => p.left)?.id ?? null,
  };
}

const needPass = (message: string) => new ApiProblem(403, "NEED_PASS", message);

/** Takes one practice, or opens a call, from what the person has. The same `ref` is only ever taken once. */
export async function spend(q: Q, me: Who, what: "practice" | "call", ref: string): Promise<void> {
  if (!(await counted(q, me))) return;
  await oneAtATime(q, me.id);
  const had = await q.query("select 1 from pass_uses where account_id = $1 and what = $2 and ref = $3", [
    me.id,
    what,
    ref,
  ]);
  if (had.length) return;
  const list = await active(q, me.id);
  const now = together(list);
  let from: Active | undefined;
  if (what === "practice") {
    if (now?.practicesLeft) from = list.find((a) => a.practices > a.did) ?? list.findLast((a) => a.practices > 0);
    else if (!(await freeLeft(q, me.id)))
      throw needPass(
        now?.practices
          ? "You have used the practices in your pass. Another pass adds more."
          : "You have used your free practices. Get a pass to carry on.",
      );
  } else {
    if (!now) throw needPass("Live calls need a pass. The sample call is free, so you can see how it works.");
    if (now.liveSecondsLeft < LEAST_CALL)
      throw needPass(
        list.every((a) => a.share)
          ? "You have used the hours that were shared with you. Ask for more, or get a pass of your own."
          : "You have used the live time in your pass. Another pass adds more.",
      );
    from = list.find((a) => a.live > a.talked) ?? list.at(-1)!;
  }
  await q.query("insert into pass_uses (account_id, pass_id, share_id, what, ref) values ($1, $2, $3, $4, $5)", [
    me.id,
    from?.id ?? null,
    from?.share ?? null,
    what,
    ref,
  ]);
}

/**
 * Writes down how long a call has been listened to, and says how much time is left; null when nothing is counted. The
 * count only goes up, and never past the time since the call began, whatever the browser says.
 */
export async function countTime(q: Q, me: Who, callId: string, seconds: number): Promise<number | null> {
  if (!(await counted(q, me))) return null;
  await oneAtATime(q, me.id);
  const rows = await q.query(
    `update pass_uses u set seen_at = now(), seconds = greatest(u.seconds, least($3::int, ceil(extract(epoch from now() - coalesce(c.started_at, c.created_at)))::int))
       from calls c where c.id = $2::uuid and u.account_id = $1 and u.what = 'call' and u.ref = $2::text returning u.id`,
    [me.id, callId, seconds],
  );
  // It began before passes were on sale, so nobody was told it would be counted.
  if (!rows.length) return null;
  return together(await active(q, me.id, callId))?.liveSecondsLeft ?? 0;
}

/**
 * One screenshot answered: a free one while there are any, then live time, and never more than is left. Call it once for
 * each answer that was kept, in the same transaction.
 */
export async function countScreenshot(q: Q, me: Who, callId: string): Promise<void> {
  if (!(await counted(q, me))) return;
  await oneAtATime(q, me.id);
  const mine = [me.id, callId];
  const use = await q.query("select 1 from pass_uses where account_id = $1 and what = 'call' and ref = $2", mine);
  // It began before passes were on sale, so nobody was told it would be counted.
  if (!use.length) return;
  const [took] = await q.query<{ free: boolean }>("select take_screenshot($1) as free", [callId]);
  if (took!.free) return;
  const { screenshotMinutes } = (await readSettings(q)).settings;
  const left = together(await active(q, me.id, callId))?.liveSecondsLeft ?? 0;
  await q.query(
    "update pass_uses set extra_seconds = extra_seconds + $3 where account_id = $1 and what = 'call' and ref = $2",
    [...mine, Math.min(left, screenshotMinutes * 60)],
  );
}

const toPayment = (r: Row): PassPayment => ({
  reference: r.reference as string,
  days: r.days as PassDays,
  amountKobo: Number(r.amount_kobo),
  status: r.status as PaymentStatus,
  createdAt: iso(r.created_at),
  receiptNo: r.receipt_no === null ? null : receiptNo(Number(r.receipt_no)),
});
const ORDER: Record<PaymentSort, string> = {
  newest: "created_at desc, id",
  oldest: "created_at, id",
  highest: "amount_kobo desc, created_at desc, id",
};

/**
 * Buying a pass. The money side stays with Dosinex, which holds the one Paystack key: it opens the checkout and says
 * what Paystack says. A pass starts only after that answer is success, in naira, for exactly the amount we asked for.
 */
@Injectable()
export class PassesService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(LettersService) private readonly letters: LettersService,
  ) {}

  async plan(me: Account): Promise<Plan> {
    await this.catchUp(me);
    return this.db.as(me.id, async (q) => {
      const { settings } = await readSettings(q);
      const now = await planNow(q, me);
      const payments = await q.query(
        "select * from passes where account_id = $1 and not given order by created_at desc, id limit 10",
        [me.id],
      );
      return {
        ...now,
        freePracticesLeft: await freeLeft(q, me.id),
        passes: passesOnSale(settings.passes),
        sharing: me.isDemo || settings.features.sharing,
        screenshotMinutes: settings.screenshotMinutes,
        payments: payments.map(toPayment),
      };
    });
  }
  /** Everything they ever started to pay for, so they can see where each payment is. */
  async mine(me: Account, query: unknown): Promise<Page<PassPayment>> {
    const { search, status, sort, page, pageSize } = read(MyPaymentsQuery, query);
    await this.catchUp(me);
    // "gold" and "30 days" find a pass by its name.
    const named = PASS_DAYS.filter((d) => passName(d).toLowerCase().includes(search.toLowerCase()));
    const from = `passes where account_id = $1 and not given and ($2::text is null or status = $2)
      and ($3 = '' or days = any($5::int[]) or reference ilike $4 or 'RCL-' || lpad(receipt_no::text, 6, '0') ilike $4)`;
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    const params = [me.id, status ?? null, search, like, named];
    return this.db.as(me.id, async (q) => {
      const [c] = await q.query<{ n: number }>(`select count(*)::int as n from ${from}`, params);
      const rows = await q.query(`select * from ${from} order by ${ORDER[sort]} limit $6 offset $7`, [
        ...params,
        pageSize,
        (page - 1) * pageSize,
      ]);
      return {
        items: rows.map(toPayment),
        total: c!.n,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(c!.n / pageSize)),
      };
    });
  }
  /** One payment, for its receipt. Someone else's looks the same as a missing one. */
  async receipt(me: Account, reference: string): Promise<PassReceipt> {
    const [r] = await this.db.as(me.id, (q) =>
      q.query("select * from passes where reference = $1 and account_id = $2 and not given", [reference, me.id]),
    );
    if (!r) throw notFound("That payment");
    const paid = r.status === "paid";
    return {
      ...toPayment(r),
      name: me.name,
      email: me.email,
      paidAt: paid ? iso(r.settled_at) : null,
      endsAt: paid ? iso(r.ends_at) : null,
      practices: Number(r.practices),
      liveSeconds: Number(r.live_seconds),
    };
  }
  /**
   * Someone who paid and closed the page still gets their pass, even if Paystack's own message never arrives. That goes
   * for one that looked unfinished a little while ago too: they may have gone back and paid.
   */
  private async catchUp(me: Account) {
    if (me.isDemo) return;
    const open = await this.db.as(me.id, (q) =>
      q.query<{ reference: string }>(
        `select reference from passes where account_id = $1 and checkout_url is not null
          and (status = 'pending' or (status = 'failed' and created_at > now() - interval '2 hours'))
          and created_at between now() - interval '2 days' and now() - interval '1 minute' order by created_at desc limit 2`,
        [me.id],
      ),
    );
    await Promise.all(open.map((p) => this.settle(p.reference)));
  }

  /** Opens a checkout and answers with Paystack's page. Pressing twice opens the same one. */
  async buy(me: Account, body: unknown): Promise<{ url: string }> {
    const input = read(BuyInput, body);
    if (me.isDemo) throw new ApiProblem(403, "DEMO", "This is a demo, so nothing can be bought here.");
    const row = await this.db.system(async (q) => {
      const { settings } = await readSettings(q);
      if (!settings.features.passes)
        throw new ApiProblem(403, "NOT_SELLING", "Passes are not on sale yet. You can use Recall without one for now.");
      const pass = settings.passes.find((p) => p.days === input.days)!;
      if (!pass.onSale)
        throw new ApiProblem(
          409,
          "NOT_ON_SALE",
          "That pass is not sold any more. Refresh the page and choose another.",
        );
      await q.query(
        `insert into passes (account_id, request_key, reference, days, amount_kobo, practices, live_seconds,
                             video_minutes, video_downloads, video_space_mb, screenshots)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict (account_id, request_key) do nothing`,
        [
          me.id,
          input.key,
          `rcl_${randomUUID().replaceAll("-", "")}`,
          input.days,
          // Fixed here: a price changed while someone is paying does not change what they were asked for.
          pass.ngnKobo,
          pass.practices,
          pass.liveHours * 3600,
          pass.videoMinutes,
          pass.videoDownloads,
          pass.videoSpaceMb,
          pass.freeScreenshots,
        ],
      );
      const [r] = await q.query("select * from passes where account_id = $1 and request_key = $2", [me.id, input.key]);
      return r!;
    });
    if (row.status !== "pending") throw new ApiProblem(409, "DONE", "That checkout is finished. Refresh the page.");
    if (row.checkout_url) return { url: row.checkout_url as string };
    const reference = row.reference as string;
    const back = new URL("/plan", input.site);
    back.searchParams.set("reference", reference);
    const away = new ApiProblem(503, "PAY_AWAY", "We could not open the payment page. Try again in a minute.");
    let opened: Awaited<ReturnType<ReturnType<Providers["dosinex"]>["payStart"]>>;
    try {
      opened = await this.providers
        .dosinex(me)
        .payStart(me.email, { reference, amountKobo: Number(row.amount_kobo), back: back.toString() });
    } catch (err) {
      // It may have opened, so the row stays open: if money was taken, it is still found and counted.
      console.error("[passes] checkout is unconfirmed:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
      throw away;
    }
    if (!("url" in opened)) {
      await this.close(reference, "failed");
      throw opened.refused === "off"
        ? new ApiProblem(503, "PAY_OFF", "Payments are not switched on yet. Try again later.")
        : away;
    }
    const { url } = opened;
    await this.db.system((q) => q.query("update passes set checkout_url = $2 where reference = $1", [reference, url]));
    return { url };
  }

  private close(reference: string, status: "failed" | "review") {
    return this.db.system((q) =>
      q.query(
        `update passes set status = $2, settled_at = now()
          where reference = $1 and (status = 'pending' or (status = 'failed' and $2 = 'review'))`,
        [reference, status],
      ),
    );
  }

  /** After Paystack sends the person back. Someone else's reference looks the same as a missing one. */
  async settleMine(me: Account, body: unknown): Promise<SettleState> {
    const { reference } = read(SettleInput, body);
    const mine = await this.db.as(me.id, (q) =>
      q.query("select 1 from passes where reference = $1 and account_id = $2", [reference, me.id]),
    );
    if (!mine.length) throw notFound("That payment");
    return (await this.settle(reference))!;
  }

  /**
   * Asks what Paystack says and acts on it. Safe to call any number of times, from anywhere, at once. Paystack calls a
   * page that is still open "abandoned", and a card can be tried again, so "failed" is not the end: money that arrives
   * later still starts the pass.
   */
  async settle(reference: string): Promise<SettleState | null> {
    const find = async () =>
      (await this.db.system((q) => q.query("select * from passes where reference = $1", [reference])))[0];
    const row = await find();
    if (!row) return null;
    const days = row.days as PassDays;
    const state = row.status as PaymentStatus;
    const open = state === "pending" || (state === "failed" && row.checkout_url !== null);
    if (!open || !reference.startsWith("rcl_")) return { state, days };
    let said;
    try {
      said = await this.providers.dosinex({ isDemo: false }).payCheck(reference);
    } catch (err) {
      // Not knowing is not a no. It stays open, and the next look asks again.
      console.error("[passes] could not check:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
      return { state, days };
    }
    if (said.status === "failed" || said.status === "abandoned") await this.close(reference, "failed");
    else if (said.status === "success") {
      if (
        said.reference !== reference ||
        said.currency !== row.currency ||
        said.amountKobo !== Number(row.amount_kobo)
      ) {
        await this.close(reference, "review");
        console.error(`[passes] ${reference} paid a different amount or currency; needs a person to look`);
      } else await this.start(reference, row.account_id as string | null, days, said.providerId);
    }
    return { state: (await find())!.status as PaymentStatus, days };
  }

  /**
   * The pass starts now. Time still left on another one they bought is added to its end, and both allowances can be used.
   * A pass from an admin runs beside it: a long gift must not stretch a short pass.
   */
  private async start(reference: string, accountId: string | null, days: number, providerId: string) {
    await this.db.system(async (q) => {
      if (accountId) await oneAtATime(q, accountId);
      const [paid] = await q.query(
        `update passes set status = 'paid', settled_at = now(), provider_id = $2, starts_at = now(),
                ends_at = greatest(now(), coalesce((select max(x.ends_at) from passes x
                  where x.account_id = $4 and x.status = 'paid' and not x.given), now())) + make_interval(days => $3)
          where reference = $1 and status in ('pending', 'failed') returning *`,
        [reference, providerId, days, accountId],
      );
      if (!paid) return;
      await q.query(
        `with next as (
           insert into receipt_counter (id, last_no) values (1, 1)
           on conflict (id) do update set last_no = receipt_counter.last_no + 1 returning last_no)
         update passes set receipt_no = next.last_no from next where reference = $1`,
        [reference],
      );
      if (accountId)
        await this.letters.write(q, accountId, "receipt", reference, {
          reference,
          days,
          amountKobo: Number(paid.amount_kobo),
          paidAt: iso(paid.settled_at),
          endsAt: iso(paid.ends_at),
          practices: Number(paid.practices),
          liveHours: Number(paid.live_seconds) / 3600,
        });
    });
    this.letters.sendSoon();
  }

  /** A made-up pass for the demo's made-up person. Its reference keeps it out of every sum. */
  async startDemo(me: Account): Promise<void> {
    await this.db.system(async (q) => {
      const month = (await readSettings(q)).settings.passes[2];
      await q.query(
        "delete from accounts where is_demo and id in (select guest_id from shared_hours where owner_id = $1)",
        [me.id],
      );
      await q.query("delete from video_downloads where account_id = $1", [me.id]);
      await q.query("delete from passes where account_id = $1", [me.id]);
      const [made] = await q.query(
        `insert into passes (account_id, request_key, reference, days, amount_kobo, practices, live_seconds, video_minutes, video_downloads, video_space_mb, screenshots, screenshots_used, status, starts_at, ends_at, settled_at, created_at)
         values ($1, 'demo', $2, 30, $5, $3, $4, $6, $7, $8, $9, least($9, 12), 'paid', now() - interval '20 days', now() + interval '10 days', now() - interval '20 days', now() - interval '20 days') returning id`,
        [
          me.id,
          `demo_${randomUUID()}`,
          month.practices,
          month.liveHours * 3600,
          month.ngnKobo,
          month.videoMinutes,
          month.videoDownloads,
          month.videoSpaceMb,
          month.freeScreenshots,
        ],
      );
      // One that was not finished, so the list of payments shows more than one kind.
      const week = (await readSettings(q)).settings.passes[1];
      await q.query(
        `insert into passes (account_id, request_key, reference, days, amount_kobo, practices, live_seconds, status, settled_at, created_at)
         values ($1, 'demo-unfinished', $2, 7, $3, $4, $5, 'failed', now() - interval '21 days', now() - interval '21 days')`,
        [me.id, `demo_${randomUUID()}`, week.ngnKobo, week.practices, week.liveHours * 3600],
      );
      // Four videos downloaded already, so the count has something to show.
      await q.query(
        `insert into video_downloads (account_id, video_key, pass_id)
         select $1, gen_random_uuid(), $2 from generate_series(1, 4)`,
        [me.id, made!.id],
      );
    });
  }

  /**
   * A pass from an admin. It starts now and runs beside any other. The hours and practices are the admin's choice; the
   * video is what that pass gives today. The same key again changes nothing.
   */
  async give(accountId: string, input: GivePassInput): Promise<void> {
    await this.db.system(async (q) => {
      const like = (await readSettings(q)).settings.passes.find((p) => p.days === input.days)!;
      await q.query(
        `insert into passes (account_id, request_key, reference, days, amount_kobo, practices, live_seconds,
                             video_minutes, video_downloads, video_space_mb, status, starts_at, ends_at, settled_at,
                             told_at, given, given_note, screenshots)
         values ($1, $2, $3, $4, 0, $5, $6, $7, $8, $9, 'paid', now(), now() + make_interval(days => $10), now(),
                 now(), true, $11, $12)
         on conflict (account_id, request_key) do nothing`,
        [
          accountId,
          `given_${input.key}`,
          `given_${randomUUID().replaceAll("-", "")}`,
          input.days,
          input.practices,
          input.liveHours * 3600,
          like.videoMinutes,
          like.videoDownloads,
          like.videoSpaceMb,
          input.lasts,
          input.note,
          like.freeScreenshots,
        ],
      );
    });
  }
  /** Ends a given pass now, and what was shared from it. A call that is on already runs to its end. */
  async endGiven(accountId: string, passId: string): Promise<boolean> {
    return this.db.system(async (q) => {
      await oneAtATime(q, accountId);
      const [ended] = await q.query(
        `update passes set stopped_at = now(), ends_at = greatest(now(), starts_at + interval '1 millisecond')
          where id = $1 and account_id = $2 and given and ends_at > now() returning id`,
        [passId, accountId],
      );
      if (!ended) return false;
      const shares = await q.query<{ id: string }>(
        `update shared_hours s set stopped_at = now(), stopped_by = 'admin',
                seconds = coalesce((select sum(u.seconds + u.extra_seconds) from pass_uses u where u.share_id = s.id), 0)
          where s.pass_id = $1 and s.stopped_at is null returning s.id`,
        [passId],
      );
      for (const s of shares)
        await q.query("delete from letters where kind = 'shared' and state = 'waiting' and ref like $1", [`${s.id}:%`]);
      return true;
    });
  }

  /** Passes sold in the last few days that nobody was told about, each handed out once. */
  async untold(): Promise<PassSold[]> {
    const rows = await this.db.system((q) =>
      q.query(
        `with told as (
           update passes set told_at = now() where status = 'paid' and told_at is null and reference like 'rcl\\_%'
             and settled_at > now() - interval '2 days' returning *)
         select t.*, coalesce(nullif(a.name, ''), 'Someone') as payer from told t left join accounts a on a.id = t.account_id
          order by t.settled_at`,
      ),
    );
    return rows.map((r) => ({
      reference: r.reference as string,
      payer: r.payer as string,
      days: r.days as PassDays,
      amountKobo: Number(r.amount_kobo),
      paidAt: iso(r.settled_at),
    }));
  }
}
