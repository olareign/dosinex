import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  ChangeHoursInput,
  type HoursFromSomeone,
  type Page,
  type RecallShare,
  SHARE_DAYS,
  SHARE_EMAILS_A_DAY,
  SHARE_LINK_HOURS,
  SHARE_PLACES,
  type SharedHours,
  type SharedPerson,
  ShareEmailInput,
  ShareHoursInput,
  type ShareInvite,
  type ShareLink,
  type ShareState,
  SharesQuery,
  ShareTokenInput,
} from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { ENV, type Env } from "../config/config.js";
import { Database, iso, isUnique, type Q, type Row } from "../database/database.js";
import { LettersService } from "../letters/letters.service.js";
import { GIVEN, oneAtATime } from "../passes/passes.service.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { readSettings } from "../settings.js";
import { shareHash, shareToken } from "./link.js";

const HOUR = 3600;
/** The page says every half minute that a call goes on. Two missed words still count as talking. */
const TALKING = "90 seconds";
const USED =
  "coalesce((select sum(u.seconds + u.extra_seconds) from pass_uses u where u.share_id = s.id), 0)::int as used";
const BUSY = `exists (select 1 from pass_uses u where u.share_id = s.id and u.what = 'call'
  and coalesce(u.seen_at, u.created_at) > now() - interval '${TALKING}'
  and exists (select 1 from calls c where c.id::text = u.ref and c.ended_at is null)) as busy`;
const ONE = `s.*, ${USED}, ${BUSY}, s.expires_at <= now() as late, s.ends_at <= now() as over`;

type Share = {
  id: string;
  owner_id: string;
  pass_id: string;
  name: string;
  place: number;
  seconds: number;
  version: number;
  guest_id: string | null;
  accepted_at: unknown;
  stopped_at: unknown;
  expires_at: unknown;
  ends_at: unknown;
  used: number;
  busy: boolean;
  late: boolean;
  over: boolean;
};
const stateOf = (s: Pick<Share, "accepted_at" | "late">): ShareState =>
  s.accepted_at ? "on" : s.late ? "expired" : "waiting";
const toPerson = (s: Share): SharedPerson => ({
  id: s.id,
  name: s.name,
  place: Number(s.place),
  state: stateOf(s),
  seconds: Number(s.seconds),
  usedSeconds: Math.min(Number(s.used), Number(s.seconds)),
  busy: s.busy,
  linkEndsAt: stateOf(s) === "waiting" ? iso(s.expires_at) : null,
});
const firstName = (name: string) => name.trim().split(/\s+/)[0]?.slice(0, 40) || "Someone";
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const talking = (name: string) =>
  new ApiProblem(409, "BUSY", `${name} is on a call with these hours right now. Try again when they finish.`);
const closed = () => new ApiProblem(403, "PAUSED", "Sharing hours is paused for now. What is already shared goes on.");

/**
 * Hours of a 30-day pass given to someone else. The owner pays and sees how much was used, never what was said. Each
 * change locks the people it is about, always in the same order, so nothing is given twice and nobody waits forever.
 */
@Injectable()
export class HoursService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(LettersService) private readonly letters: LettersService,
  ) {}

  private token = (s: Pick<Share, "id" | "version">) => shareToken(this.env.RECALL_WEB_SECRET, s.id, s.version);
  private lock = async (q: Q, ...ids: (string | null)[]) => {
    for (const id of [...new Set(ids.filter((i) => i !== null))].sort()) await oneAtATime(q, id);
  };

  // ── What someone sees ─────────────────────────────────────────────────────

  async view(me: Account): Promise<SharedHours> {
    // A guest's use and an owner's name belong to the other person, so this reads as the server, by id only.
    return this.db.system(async (q) => ({ owner: await this.ownerView(q, me), from: await this.from(q, me) }));
  }
  private async ownerView(q: Q, me: Account): Promise<SharedHours["owner"]> {
    const { features } = (await readSettings(q)).settings;
    if (!me.isDemo && (!features.passes || me.tester)) return null;
    const passes = await this.passes(q, me.id);
    const shares = await q.query<Share>(
      `select ${ONE} from shared_hours s where s.owner_id = $1 and s.ends_at > now() order by s.created_at, s.id`,
      [me.id],
    );
    // Switched off, new ones cannot be made, but what is shared can still be seen and stopped.
    const on = me.isDemo || features.sharing;
    if (!passes.length || (!on && !shares.some((s) => !s.stopped_at))) return null;
    const people = shares.filter((s) => !s.stopped_at).map(toPerson);
    const taken = people.filter((p) => p.state !== "expired").length;
    const sum = (f: (p: (typeof passes)[number]) => number) => passes.reduce((n, p) => n + f(p), 0);
    const left = Math.max(
      0,
      sum((p) => p.left),
    );
    return {
      endsAt: iso(passes.at(-1)!.ends_at),
      seconds: sum((p) => p.live),
      ownSeconds: sum((p) => p.own),
      pastSeconds: shares.filter((s) => s.stopped_at).reduce((n, s) => n + Number(s.seconds), 0),
      leftSeconds: left,
      canGive: on && taken < SHARE_PLACES ? this.most(passes, left) : 0,
      places: SHARE_PLACES,
      emails: me.isDemo || (features.emails && features.shareEmails),
      people,
    };
  }
  /** Running 30-day passes, the one that ends last at the end, with what is left to use or give on each. */
  private async passes(q: Q, ownerId: string) {
    const rows = await q.query<{ id: string; ends_at: unknown; live: number; own: number; given: number }>(
      `select p.id, p.ends_at, p.live_seconds as live, ${GIVEN},
              coalesce((select sum(u.seconds + u.extra_seconds) from pass_uses u where u.pass_id = p.id and u.share_id is null), 0)::int as own
         from passes p where p.account_id = $1 and p.status = 'paid' and p.days = $2
          and p.starts_at <= now() and p.ends_at > now() order by p.ends_at, p.id`,
      [ownerId, SHARE_DAYS],
    );
    return rows.map((r) => {
      const [live, own, given] = [Number(r.live), Number(r.own), Number(r.given)];
      // A long call may have used more than its own pass held, so this can be below nothing.
      return { id: r.id, ends_at: r.ends_at, live, own, left: live - own - given };
    });
  }
  /** Whole hours one person can be given: from a single pass, and never more than is left altogether. */
  private most = (passes: { left: number }[], left: number) =>
    Math.max(
      0,
      Math.floor(
        Math.min(
          left,
          ...passes
            .map((p) => p.left)
            .sort((a, b) => b - a)
            .slice(0, 1),
        ) / HOUR,
      ),
    );

  private async from(q: Q, me: Account): Promise<HoursFromSomeone[]> {
    const rows = await q.query<Share & { by: string }>(
      `select ${ONE}, a.name as by from shared_hours s join accounts a on a.id = s.owner_id
        where s.guest_id = $1 and s.stopped_at is null and s.ends_at > now() order by s.ends_at, s.id`,
      [me.id],
    );
    if (!rows.length) return [];
    const calls = await q.query<{ share_id: string; id: string; title: string; seconds: number; at: unknown }>(
      `select u.share_id, c.id, c.title, u.seconds + u.extra_seconds as seconds, coalesce(c.started_at, c.created_at) as at
         from pass_uses u join calls c on c.id::text = u.ref and c.account_id = u.account_id
        where u.account_id = $1 and u.what = 'call' and u.share_id = any($2::uuid[]) and u.seconds + u.extra_seconds > 0
        order by at desc limit 50`,
      [me.id, rows.map((r) => r.id)],
    );
    return rows.map((r) => ({
      id: r.id,
      by: firstName(r.by),
      seconds: Number(r.seconds),
      usedSeconds: Math.min(Number(r.used), Number(r.seconds)),
      endsAt: iso(r.ends_at),
      calls: calls
        .filter((c) => c.share_id === r.id)
        .map((c) => ({ id: c.id, title: c.title, seconds: Number(c.seconds), at: iso(c.at) })),
    }));
  }

  // ── What the owner does ───────────────────────────────────────────────────

  private async may(q: Q, me: Account) {
    const { features } = (await readSettings(q)).settings;
    if (me.isDemo) return;
    if (!features.sharing) throw closed();
    if (!features.passes || me.tester)
      throw new ApiProblem(409, "NOTHING_COUNTED", "Your hours are not counted, so there is nothing to share.");
  }
  /** One of the owner's own, with the locks held. Somebody else's looks the same as a missing one. */
  private async mine(q: Q, ownerId: string, id: string): Promise<Share> {
    const find = () =>
      q.query<Share>(`select ${ONE} from shared_hours s where s.id = $1 and s.owner_id = $2 and s.stopped_at is null`, [
        id,
        ownerId,
      ]);
    const [first] = await find();
    if (!first) throw notFound("That person");
    await this.lock(q, ownerId, first.guest_id);
    const [now] = await find();
    if (!now) throw notFound("That person");
    // Accepted in the moment before the lock: the guest's own lock is needed too, so begin again.
    if (now.guest_id !== first.guest_id) throw new ApiProblem(409, "CHANGED", "They have just joined. Try again.");
    return now;
  }
  private async room(q: Q, ownerId: string, hours: number) {
    const taken = await q.query(
      `select 1 from shared_hours s where s.owner_id = $1 and s.stopped_at is null and s.ends_at > now()
          and (s.accepted_at is not null or s.expires_at > now())`,
      [ownerId],
    );
    if (taken.length >= SHARE_PLACES)
      throw new ApiProblem(
        409,
        "FULL",
        `You already share with ${SHARE_PLACES} people, which is the most. Stop sharing with one first.`,
      );
    const passes = await this.passes(q, ownerId);
    if (!passes.length)
      throw new ApiProblem(403, "NEED_PASS", "Only a running 30-day pass can be shared. Get one to share your hours.");
    const most = this.most(
      passes,
      Math.max(
        0,
        passes.reduce((n, p) => n + p.left, 0),
      ),
    );
    if (hours > most)
      throw new ApiProblem(
        409,
        "TOO_MANY",
        most
          ? `You have ${plural(most, "hour")} left to give.`
          : "You have less than an hour left, so none can be given.",
      );
    return passes.findLast((p) => p.left >= hours * HOUR)!;
  }

  async share(me: Account, body: unknown): Promise<ShareLink> {
    const { key, name, hours } = read(ShareHoursInput, body);
    return this.db.system(async (q) => {
      await this.lock(q, me.id);
      const find = async () =>
        (
          await q.query<Share>(`select ${ONE} from shared_hours s where s.owner_id = $1 and s.request_key = $2`, [
            me.id,
            key,
          ])
        )[0];
      const had = await find();
      if (had?.stopped_at) throw notFound("That person");
      if (!had) {
        await this.may(q, me);
        const pass = await this.room(q, me.id, hours);
        const id = randomUUID();
        await q.query(
          `insert into shared_hours (id, owner_id, request_key, pass_id, ends_at, name, seconds, token_hash, expires_at, place)
           values ($1, $2, $3, $4, $5, $6, $7, $8, least(now() + make_interval(hours => $9), $5),
             (select min(n) from generate_series(0, 200) n where n not in
               (select t.place from shared_hours t where t.owner_id = $2 and t.stopped_at is null)))`,
          [
            id,
            me.id,
            key,
            pass.id,
            pass.ends_at,
            name,
            hours * HOUR,
            shareHash(this.token({ id, version: 1 })),
            SHARE_LINK_HOURS,
          ],
        );
      }
      const made = (await find())!;
      return { person: toPerson(made), token: this.token(made) };
    });
  }

  /** The link again while it works, or a new one once it ran out. */
  async link(me: Account, id: string): Promise<ShareLink> {
    return this.db.system(async (q) => {
      const s = await this.mine(q, me.id, id);
      if (s.accepted_at) throw new ApiProblem(409, "USED", `${s.name} has already joined, so no link is needed.`);
      if (!s.late) return { person: toPerson(s), token: this.token(s) };
      await this.may(q, me);
      const pass = await this.room(q, me.id, Number(s.seconds) / HOUR);
      const next = { id, version: Number(s.version) + 1 };
      await q.query(
        `update shared_hours set version = $2, token_hash = $3, pass_id = $4, ends_at = $5,
                expires_at = least(now() + make_interval(hours => $6), $5) where id = $1`,
        [id, next.version, shareHash(this.token(next)), pass.id, pass.ends_at, SHARE_LINK_HOURS],
      );
      return { person: toPerson(await this.mine(q, me.id, id)), token: this.token(next) };
    });
  }

  async change(me: Account, id: string, body: unknown): Promise<SharedHours> {
    const { hours } = read(ChangeHoursInput, body);
    await this.db.system(async (q) => {
      const s = await this.mine(q, me.id, id);
      const [to, now, used] = [hours * HOUR, Number(s.seconds), Number(s.used)];
      if (s.over || stateOf(s) === "expired")
        throw new ApiProblem(409, "EXPIRED", "That link ran out before it was used. Make a new one first.");
      if (to > now) {
        await this.may(q, me);
        const passes = await this.passes(q, me.id);
        const total = passes.reduce((n, p) => n + p.left, 0);
        const room = Math.max(0, Math.min(total, passes.find((p) => p.id === s.pass_id)?.left ?? 0));
        if (to - now > room)
          throw new ApiProblem(
            409,
            "TOO_MANY",
            `The most you can give ${s.name} is ${plural(Math.floor((now + room) / HOUR), "hour")}.`,
          );
      } else if (to < now) {
        if (to < used)
          throw new ApiProblem(
            409,
            "ALREADY_USED",
            `${s.name} has used more than that. The least is ${plural(Math.ceil(used / HOUR), "hour")}.`,
          );
        if (s.busy) throw talking(s.name);
      }
      await q.query("update shared_hours set seconds = $2 where id = $1", [id, to]);
    });
    return this.view(me);
  }

  async stop(me: Account, id: string): Promise<SharedHours> {
    await this.db.system(async (q) => {
      const s = await this.mine(q, me.id, id);
      if (s.busy) throw talking(s.name);
      await this.end(q, s, "owner");
    });
    return this.view(me);
  }
  /** What was used stays used. The rest is the owner's again. */
  private async end(q: Q, s: Share, by: "owner" | "admin") {
    await q.query("update shared_hours set seconds = $2, stopped_at = now(), stopped_by = $3 where id = $1", [
      s.id,
      s.accepted_at ? Math.min(Number(s.used), Number(s.seconds)) : 0,
      by,
    ]);
    await q.query("delete from letters where kind = 'shared' and state = 'waiting' and ref like $1", [`${s.id}:%`]);
  }

  /** Once for each link. The address is used for this email only and the guest may join with any account. */
  async email(me: Account, id: string, body: unknown): Promise<{ sent: true }> {
    const { email } = read(ShareEmailInput, body);
    await this.db.system(async (q) => {
      const s = await this.mine(q, me.id, id);
      if (stateOf(s) !== "waiting")
        throw s.accepted_at
          ? new ApiProblem(409, "USED", `${s.name} has already joined, so no email is needed.`)
          : new ApiProblem(409, "EXPIRED", "That link ran out before it was used. Make a new one first.");
      // The demo shows what happens, and writes to nobody.
      if (me.isDemo) return;
      const { features } = (await readSettings(q)).settings;
      if (!features.emails || !features.shareEmails)
        throw new ApiProblem(403, "PAUSED", "Sending by email is paused. Copy the link and send it yourself.");
      const ref = `${s.id}:${s.version}`;
      const [today] = await q.query<{ n: number }>(
        "select count(*)::int as n from letters where account_id = $1 and kind = 'shared' and created_at > now() - interval '1 day' and ref <> $2",
        [me.id, ref],
      );
      if (today!.n >= SHARE_EMAILS_A_DAY)
        throw new ApiProblem(
          429,
          "DAILY_LIMIT",
          "That is all the emails for today. Copy the link and send it yourself.",
        );
      const had = await q.query<{ to: string }>(
        "select facts->>'to' as to from letters where account_id = $1 and kind = 'shared' and ref = $2",
        [me.id, ref],
      );
      if (had[0] && had[0].to !== email)
        throw new ApiProblem(
          409,
          "SENT",
          `This link was already emailed to ${had[0].to}. Copy it to send it somewhere else.`,
        );
      await this.letters.write(q, me.id, "shared", ref, {
        to: email,
        share: s.id,
        guest: firstName(s.name),
        by: firstName(me.name),
        hours: Number(s.seconds) / HOUR,
        linkEndsAt: iso(s.expires_at),
      });
    });
    if (!me.isDemo) this.letters.sendSoon();
    return { sent: true };
  }

  // ── What the guest does ───────────────────────────────────────────────────

  private async byToken(q: Q, token: string): Promise<(Share & { by: string; demo: boolean }) | undefined> {
    const [s] = await q.query<Share & { by: string; demo: boolean }>(
      `select ${ONE}, a.name as by, a.is_demo as demo from shared_hours s join accounts a on a.id = s.owner_id where s.token_hash = $1`,
      [shareHash(token)],
    );
    return s;
  }
  /** Before anyone signs in. A link that was used, ran out or never was says nothing about whose it is. */
  async look(body: unknown): Promise<ShareInvite> {
    const token = ShareTokenInput.safeParse(body).data?.token;
    const s = token ? await this.db.system((q) => this.byToken(q, token)) : undefined;
    if (!s || s.stopped_at || s.over || (!s.accepted_at && s.late)) return { state: "gone" };
    if (s.accepted_at) return { state: "used" };
    return {
      state: "open",
      by: firstName(s.by),
      hours: Number(s.seconds) / HOUR,
      linkEndsAt: iso(s.expires_at),
      endsAt: iso(s.ends_at),
      demo: s.demo,
    };
  }

  async accept(me: Account, body: unknown): Promise<SharedHours> {
    const { token } = read(ShareTokenInput, body);
    const gone = () =>
      new ApiProblem(410, "GONE", "This link does not work any more. Ask the person who sent it for a new one.");
    await this.db.system(async (q) => {
      const first = await this.byToken(q, token);
      if (!first) throw gone();
      if (first.owner_id === me.id)
        throw new ApiProblem(409, "OWN", "This is your own link. Send it to the person you want to share with.");
      // The demo's hours are made up, and a visitor of the demo cannot take real ones.
      if (first.demo) throw new ApiProblem(409, "DEMO", "This link is from the demo, so it holds no real hours.");
      if (me.isDemo) throw new ApiProblem(409, "DEMO", "Sign in with your own account to accept these hours.");
      await this.lock(q, first.owner_id, me.id);
      const s = (await this.byToken(q, token))!;
      // Pressed twice, or opened again later: it is theirs already.
      if (s.guest_id === me.id && !s.stopped_at) return;
      if (s.accepted_at)
        throw new ApiProblem(
          410,
          "GONE",
          `Someone has already used this link. Ask ${firstName(s.by)} for one of your own.`,
        );
      if (s.stopped_at || s.late || s.over) throw gone();
      if (me.tester)
        throw new ApiProblem(
          409,
          "FULL_ACCESS",
          "You already have full access to Recall, so you do not need these hours.",
        );
      try {
        await q.query("update shared_hours set guest_id = $2, accepted_at = now() where id = $1", [s.id, me.id]);
      } catch (err) {
        if (!isUnique(err)) throw err;
        throw new ApiProblem(
          409,
          "ALREADY",
          `${firstName(s.by)} already shares hours with you. Ask them to raise yours instead of sending a new link.`,
        );
      }
    });
    return this.view(me);
  }

  // ── For the admin dashboard ───────────────────────────────────────────────

  async list(query: unknown): Promise<Page<RecallShare>> {
    const { search, state, sort, page, pageSize } = read(SharesQuery, query);
    const from = `passes x join shared_hours s on s.pass_id = x.id join accounts o on o.id = s.owner_id and not o.is_demo
        left join accounts g on g.id = s.guest_id
      where ($3::text is null or (x.ends_at > now()) = ($3 = 'running'))
      group by x.id
      having $1 = '' or bool_or(o.name ilike $2 or o.email ilike $2 or s.name ilike $2 or g.name ilike $2 or g.email ilike $2)`;
    const params = [search, `%${search.replace(/[\\%_]/g, "\\$&")}%`, state ?? null];
    const order = {
      newest: "max(s.created_at) desc",
      ending: "(x.ends_at <= now()), x.ends_at",
      hours: "sum(s.seconds) desc",
    }[sort];
    return this.db.system(async (q) => {
      const [c] = await q.query<{ n: number }>(`select count(*)::int as n from (select x.id from ${from}) t`, params);
      const ids = await q.query<{ id: string }>(`select x.id from ${from} order by ${order}, x.id limit $4 offset $5`, [
        ...params,
        pageSize,
        (page - 1) * pageSize,
      ]);
      const rows = await q.query<Row & Share>(
        `select ${ONE}, o.name as owner_name, o.email as owner_email, op.id as owner_person,
                g.name as guest_name, g.email as guest_email, gp.id as guest_person
           from shared_hours s join accounts o on o.id = s.owner_id left join people op on op.email = o.email
           left join accounts g on g.id = s.guest_id left join people gp on gp.email = g.email
          where s.pass_id = any($1::uuid[]) order by s.created_at, s.id`,
        [ids.map((i) => i.id)],
      );
      const who = (id: unknown, name: unknown, email: unknown) =>
        id ? { id: id as string, name: name as string, email: email as string } : null;
      const items = ids.map(({ id }): RecallShare => {
        const all = rows.filter((r) => r.pass_id === id);
        const first = all[0]!;
        const people = all.map((r) => ({
          id: r.id,
          name: r.name,
          state: r.stopped_at ? ("stopped" as const) : stateOf(r),
          seconds: Number(r.seconds),
          usedSeconds: Math.min(Number(r.used), Number(r.seconds)),
          guest: who(r.guest_person, r.guest_name, r.guest_email),
        }));
        const held = people.filter((p) => p.state !== "expired");
        return {
          passId: id,
          owner: who(first.owner_person, first.owner_name, first.owner_email),
          endsAt: iso(first.ends_at),
          running: !first.over,
          sharedSeconds: held.reduce((n, p) => n + p.seconds, 0),
          usedSeconds: held.reduce((n, p) => n + p.usedSeconds, 0),
          places: people.filter((p) => p.state === "on" || p.state === "waiting").length,
          people,
        };
      });
      return { items, total: c!.n, page, pageSize, totalPages: Math.max(1, Math.ceil(c!.n / pageSize)) };
    });
  }
  /** An admin's stop does not wait for a call to end. */
  async stopFor(id: string): Promise<{ owner: string; guest: string }> {
    return this.db.system(async (q) => {
      const [row] = await q.query<{ owner_id: string; email: string }>(
        `select s.owner_id, o.email from shared_hours s join accounts o on o.id = s.owner_id
          where s.id = $1 and s.stopped_at is null and not o.is_demo`,
        [id],
      );
      if (!row) throw notFound("That share");
      const s = await this.mine(q, row.owner_id, id);
      await this.end(q, s, "admin");
      return { owner: row.email, guest: s.name };
    });
  }
}
