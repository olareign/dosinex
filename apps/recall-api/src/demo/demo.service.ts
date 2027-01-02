import { randomUUID } from "node:crypto";
import { Inject, Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type { SessionStart } from "@dosinex/recall";
import { type Account, AuthService } from "../auth/auth.js";
import { ENV, type Env } from "../config/config.js";
import { CallsService } from "../calls/calls.service.js";
import { CuesService } from "../cues/cues.service.js";
import { CvsService } from "../cv-list/cvs.service.js";
import { Database } from "../database/database.js";
import { everyHour } from "../hourly.js";
import { SharesService } from "../dosinex/shares.service.js";
import { HoursService } from "../hours/hours.service.js";
import { MemoryService } from "../memory/memory.service.js";
import { SortWorker } from "../memory/sort-worker.js";
import { PassesService } from "../passes/passes.service.js";
import { PracticeService } from "../practice/practice.service.js";
import { notFound } from "../problem.js";
import { SettingsService } from "../settings.js";
import {
  DEMO_ANSWERS,
  DEMO_CALLS,
  DEMO_CVS,
  DEMO_FRIENDS,
  DEMO_HISTORY,
  DEMO_JOBS,
  DEMO_NEXT,
  DEMO_PASTE_LATER,
} from "./seed.js";

/**
 * A demo is a real account flagged `is_demo`, filled through the same services everyone uses. Each visitor gets their
 * own, so nobody sees what another visitor typed, and it is deleted after a day. Providers keeps it off the outside.
 */
@Injectable()
export class DemoService implements OnApplicationBootstrap, OnApplicationShutdown {
  private round: { stop(): void } | undefined;
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MemoryService) private readonly memory: MemoryService,
    @Inject(CvsService) private readonly cvs: CvsService,
    @Inject(SortWorker) private readonly worker: SortWorker,
    @Inject(SharesService) private readonly shares: SharesService,
    @Inject(PracticeService) private readonly practices: PracticeService,
    @Inject(CuesService) private readonly cues: CuesService,
    @Inject(CallsService) private readonly calls: CallsService,
    @Inject(PassesService) private readonly passes: PassesService,
    @Inject(HoursService) private readonly hours: HoursService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === "test") return;
    // On the shared hourly clock, so it wakes the database together with the other backups.
    this.round = everyHour(() => void this.sweep().catch(() => console.error("[demo] sweep failed")));
  }
  onApplicationShutdown() {
    this.round?.stop();
  }
  async sweep() {
    await this.db.system(async (q) => {
      await q.query("delete from accounts where is_demo and created_at < now() - interval '1 day'");
      await q.query("delete from passes where account_id is null and reference like 'demo\\_%'");
    });
  }

  async isOpen(): Promise<boolean> {
    return this.env.DEMO_ENABLED && (await this.settings.on("demo"));
  }
  async enter(): Promise<SessionStart> {
    if (!(await this.isOpen())) throw notFound("The demo");
    const [row] = await this.db.system((q) =>
      q.query<{ id: string; email: string; name: string }>(
        "insert into accounts (email, name, is_demo) values ($1, 'Tobi Adeyemi', true) returning id, email, name",
        [`demo-${randomUUID()}@recall.invalid`],
      ),
    );
    const account: Account = { ...row!, isDemo: true, tester: false };
    try {
      await this.fill(account);
    } catch (err) {
      await this.auth.erase(account.id);
      throw err;
    }
    return this.db.system((q) => this.auth.open(q, account.id, 1));
  }

  async reset(me: Account): Promise<{ ok: true }> {
    if (!this.env.DEMO_ENABLED || !me.isDemo) throw notFound();
    await this.db.as(me.id, async (q) => {
      for (const t of [
        "imports",
        "cues",
        "calls",
        "practices",
        "items",
        "shares",
        "cvs",
        "call_details",
        "usage_days",
        "connections",
      ])
        await q.query(`delete from ${t} where account_id = $1`, [me.id]);
    });
    await this.fill(me);
    return { ok: true };
  }

  /** A made-up friend with hours, part used, and a link nobody opened yet. One place is left to try. */
  private async shareHours(me: Account) {
    for (const f of DEMO_FRIENDS) {
      const { person } = await this.hours.share(me, { key: `seed-${randomUUID()}`, name: f.name, hours: f.hours });
      if (!f.used) continue;
      await this.db.system(async (q) => {
        const [guest] = await q.query<{ id: string }>(
          "insert into accounts (email, name, is_demo) values ($1, $2, true) returning id",
          [`demo-${randomUUID()}@recall.invalid`, f.name],
        );
        await q.query("update shared_hours set guest_id = $2, accepted_at = now() where id = $1", [
          person.id,
          guest!.id,
        ]);
        await q.query(
          `insert into pass_uses (account_id, pass_id, share_id, what, ref, seconds)
           select $1, pass_id, id, 'call', 'seed', $3 from shared_hours where id = $2`,
          [guest!.id, person.id, f.used],
        );
      });
    }
  }

  private async fill(me: Account) {
    await this.passes.startDemo(me);
    const sorted = async (text: string, source: string) => {
      const r = await this.memory.paste(me, { text, source });
      await this.worker.drain();
      return r.import.id;
    };
    await sorted(DEMO_HISTORY, "ChatGPT");
    await this.shares.share(me, { ids: ["main"] });
    const waiting = await this.memory.items(me, { state: "waiting", pageSize: 50 });
    for (const i of waiting.items)
      await this.memory.setState(me, i.id, { state: i.title === "Football on Sundays" ? "removed" : "kept" });
    // Left for the visitor to check: one clash, one guess, and a few plain ones.
    await sorted(DEMO_PASTE_LATER, "Claude");

    const stories = await this.memory.items(me, { state: "kept", kind: "story", pageSize: 50 });
    for (const s of stories.items.slice(0, 2)) await this.cues.fromItem(me, { itemId: s.id });

    const ages = [18, 13, 9, 4, 0];
    for (const [n, job] of DEMO_JOBS.entries()) {
      const p = await this.practices.create(me, { key: `seed-${randomUUID()}`, ...job });
      const answers = DEMO_ANSWERS[n] ?? [];
      let now = p;
      for (const a of answers) {
        const question = p.questions.find((x) => x.item?.title === a.about);
        if (!question) continue;
        for (const text of a.tries)
          now = await this.practices.answer(me, question.id, {
            key: `seed-${randomUUID()}`,
            text,
            seconds: Math.round(text.split(/\s+/).length / 2.3),
            how: "spoken",
          });
        if (a.save) {
          const last = now.questions.find((x) => x.id === question.id)?.answers.at(-1);
          if (last) await this.practices.save(me, last.id);
        }
      }
      if (n < DEMO_JOBS.length - 1) await this.practices.finish(me, p.id);
      // Spread over the past days, so the history looks lived in.
      await this.db.as(me.id, async (q) => {
        await q.query(
          "update practices set created_at = now() - make_interval(days => $3) where id = $1 and account_id = $2",
          [p.id, me.id, ages[n] ?? 0],
        );
        await q.query(
          "update answers set created_at = created_at - make_interval(days => $3) where account_id = $2 and question_id in (select id from questions where practice_id = $1)",
          [p.id, me.id, ages[n] ?? 0],
        );
      });
    }
    for (const { daysAgo, seconds, lines: said, ...about } of DEMO_CALLS) {
      const lines = said.map((l, n) => ({ ...l, at: Math.round((seconds * n) / said.length) }));
      const gave: { id: string; at: number }[] = [];
      const c = await this.calls.start(me, { key: `seed-${randomUUID()}`, allowed: true, ...about });
      for (const [n, l] of lines.entries())
        if (l.who === "them") {
          const made = await this.calls.help(me, c.id, {
            key: `seed-${randomUUID()}`,
            lines: lines.slice(Math.max(0, n - 5), n + 1).map(({ who, text }) => ({ who, text })),
          });
          if (made) gave.push({ id: made.id, at: l.at + 3 });
        }
      await this.calls.end(me, c.id, { seconds, lines });
      await this.db.as(me.id, async (q) => {
        await q.query(
          "update calls set created_at = now() - make_interval(days => $3) where id = $1 and account_id = $2",
          [c.id, me.id, daysAgo],
        );
        // Each suggestion came right after its question, not all in the second they were seeded.
        await q.query(
          `update call_moments m set created_at = now() - make_interval(days => $3) + make_interval(secs => t.at)
             from unnest($4::uuid[], $5::int[]) as t(id, at) where t.id = m.id and m.call_id = $1 and m.account_id = $2`,
          [c.id, me.id, daysAgo, gave.map((g) => g.id), gave.map((g) => g.at)],
        );
        await q.query("update pass_uses set seconds = $3 where account_id = $1 and what = 'call' and ref = $2", [
          me.id,
          c.id,
          seconds,
        ]);
      });
    }
    await this.shareHours(me);
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setUTCHours(10, 0, 0, 0);
    const cvIds: string[] = [];
    // The newest shows first, so the one for tomorrow goes in last.
    for (const { name, text } of [...DEMO_CVS].reverse())
      cvIds.push((await this.cvs.save(me, { name, data: Buffer.from(text).toString("base64") })).cv.id);
    await this.calls.plan(me, {
      key: `seed-${randomUUID()}`,
      at: tomorrow.toISOString(),
      ...DEMO_NEXT,
      cvId: cvIds.at(-1),
    });
    await this.db.as(me.id, async (q) => {
      // Shows what connected apps look like. They hold no token, so nothing outside can use them.
      await q.query(
        `insert into connections (account_id, name, created_at, last_used_at, expires_at) values
           ($1, 'Claude', now() - interval '9 days', now() - interval '2 hours', now() + interval '2 days'),
           ($1, 'Codex', now() - interval '3 days', null, now() + interval '2 days')`,
        [me.id],
      );
      await q.query(
        `insert into imports (account_id, kind, label, content_hash, status, item_count, created_at)
         values ($1, 'app', 'Claude', 'demo-from-claude', 'ready', 9, now() - interval '9 days')`,
        [me.id],
      );
      await q.query("delete from usage_days where account_id = $1", [me.id]);
    });
  }
}
