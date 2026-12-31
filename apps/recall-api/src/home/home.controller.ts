import { Controller, Delete, Get, HttpCode, Inject } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { type Home, type Me as MeView, PARTS, type Remarks } from "@dosinex/recall";
import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";
import { type Account, AuthService, Me, Public } from "../auth/auth.js";
import { CallsService } from "../calls/calls.service.js";
import { ConnectService } from "../connect/connect.service.js";
import { Database, iso } from "../database/database.js";
import { planNow } from "../passes/passes.service.js";
import { Providers } from "../providers.js";
import { SettingsService } from "../settings.js";

@Controller()
export class HomeController {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CallsService) private readonly calls: CallsService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(ConnectService) private readonly connect: ConnectService,
  ) {}

  /**
   * The host asks this every few seconds, so it never touches the database: an answer here would keep the database
   * awake all day. Whether the database answers is a separate address, asked only when someone wants to know.
   */
  @Public() @SkipThrottle() @Get("health") health() {
    return { ok: true };
  }
  @Public() @Get("health/db") async healthDb() {
    await this.db.system((q) => q.query("select 1"));
    return { ok: true, database: true };
  }
  @Get("v1/me") async me(@Me() me: Account): Promise<MeView> {
    // Asked for by every page, so nothing waits for anything else.
    const [now, plan, brain, voice, connect] = await Promise.all([
      this.settings.read().then((s) => s.settings),
      this.db.as(me.id, (q) => planNow(q, me)),
      this.providers.brain(me),
      this.providers.voice(me),
      this.connect.isOpen(me),
    ]);
    const features = me.isDemo ? DEFAULT_RECALL_SETTINGS.features : now.features;
    const speeds = me.isDemo ? DEFAULT_RECALL_SETTINGS.speeds : now.speeds;
    return {
      id: me.id,
      name: me.name,
      plan,
      email: me.isDemo ? "" : me.email,
      isDemo: me.isDemo,
      ai: brain.writer === "ai",
      voice: voice !== null,
      online: features.online && this.providers.videos(me) !== null,
      features: {
        practice: features.practice,
        live: features.live,
        cues: features.cues,
        cvs: features.cvs,
        speaking: features.speaking,
        recorder: features.recorder,
        backdrops: features.backdrops,
        screenshots: features.screenshots,
        // Unlike the rest, the demo follows this one too: until it opens, nobody is shown it.
        desktop: now.features.desktop,
        hiddenCard: features.hiddenCard,
        connect,
        install: now.features.install,
        welcome: features.welcome,
        callCvs: features.callCvs,
      },
      // Only names: which AI each speed uses stays with the admin.
      speeds: speeds.shown ? { start: speeds.start } : null,
      // The demo shows the usual list, whatever the admin keeps.
      fields: me.isDemo ? DEFAULT_RECALL_SETTINGS.fields : now.fields,
    };
  }
  /** Closes the Recall account: memory, practices, cues and sessions. The Dosinex account is not touched. */
  @Delete("v1/me") @HttpCode(204) erase(@Me() me: Account) {
    return this.auth.erase(me.id);
  }

  @Get("v1/home") home(@Me() me: Account): Promise<Home> {
    return this.db.as(me.id, async (q) => {
      const [n] = await q.query<{
        practices: number;
        stories: number;
        saved: number;
        waiting: number;
        doubts: number;
        kept: number;
        cued: number;
        calls: number;
      }>(
        `select (select count(*)::int from practices where account_id = $1 and finished_at is not null) as practices,
                (select count(*)::int from items where account_id = $1 and state = 'kept' and kind = 'story') as stories,
                (select count(*)::int from answers where account_id = $1 and saved_at is not null) as saved,
                (select count(*)::int from items where account_id = $1 and state = 'waiting') as waiting,
                (select count(*)::int from items where account_id = $1 and state = 'waiting' and check_reason is not null) as doubts,
                (select count(*)::int from items where account_id = $1 and state = 'kept') as kept,
                (select count(*)::int from items i where account_id = $1 and state = 'kept' and kind = 'story' and exists (select 1 from cues c where c.item_id = i.id)) as cued,
                (select count(*)::int from calls where account_id = $1 and ended_at is not null) as calls`,
        [me.id],
      );
      // The latest try at each question.
      const recent = await q.query(
        `select * from (select distinct on (a.question_id) q.practice_id, q.text, a.saved_at, a.created_at, a.feedback
           from answers a join questions q on q.id = a.question_id where a.account_id = $1 order by a.question_id, a.attempt desc) t
         order by created_at desc limit 4`,
        [me.id],
      );
      const parts = await q.query<{ id: string; job_title: string; created_at: unknown; average: number }>(
        `select * from (select p.id, p.job_title, p.created_at, round(avg(t.n), 1)::float as average from practices p join (
            select distinct on (a.question_id) q.practice_id, jsonb_array_length(a.feedback->'covered') as n
            from answers a join questions q on q.id = a.question_id where a.account_id = $1 order by a.question_id, a.attempt desc) t on t.practice_id = p.id
          where p.finished_at is not null
          group by p.id order by p.created_at desc limit 12) r order by created_at`,
        [me.id],
      );
      const [covered] = await q.query<Home["covered"]>(
        `select count(*)::int as answers, ${PARTS.map((p) => `count(*) filter (where covered ? '${p}')::int as ${p}`).join(", ")}
           from (select distinct on (question_id) feedback->'covered' as covered from answers
                 where account_id = $1 and feedback is not null order by question_id, attempt desc) t`,
        [me.id],
      );
      const practised = await q.query<{ at: unknown }>(
        `select max(a.created_at) as at from answers a join questions q on q.id = a.question_id
          where a.account_id = $1 and a.created_at > now() - interval '45 days'
          group by q.practice_id, date_trunc('hour', a.created_at) order by at`,
        [me.id],
      );
      const [call] = await q.query<{ id: string; title: string; remarks: Remarks; created_at: unknown }>(
        "select id, title, remarks, created_at from calls where account_id = $1 and remarks is not null order by created_at desc limit 1",
        [me.id],
      );
      const [open] = await q.query<{ id: string; job_title: string }>(
        "select id, job_title from practices where account_id = $1 and finished_at is null order by created_at desc limit 1",
        [me.id],
      );
      const [bare] = await q.query<{ title: string }>(
        "select title from items i where account_id = $1 and state = 'kept' and kind = 'story' and body <> '' and not exists (select 1 from cues c where c.item_id = i.id) order by created_at desc limit 1",
        [me.id],
      );
      const attention: Home["attention"] = [];
      if (n!.kept === 0 && n!.waiting === 0)
        attention.push({
          kind: "start",
          title: "Tell Recall what you have done",
          detail: "Bring a CV or paste what your AI app knows about you.",
          href: "/memory/add",
        });
      if (n!.waiting > 0)
        attention.push({
          kind: "check",
          title: `${n!.waiting} ${n!.waiting === 1 ? "item" : "items"} to check`,
          detail: n!.doubts
            ? `${n!.doubts} may not be right. Recall uses only what you keep.`
            : "Recall uses only what you keep.",
          href: "/memory?state=waiting",
        });
      if (open)
        attention.push({
          kind: "again",
          title: "Carry on with your practice",
          detail: open.job_title,
          href: `/practice/${open.id}`,
        });
      if (bare)
        attention.push({
          kind: "cue",
          title: "Make cues for a story",
          detail: bare.title,
          href: "/memory?state=kept&kind=story",
        });
      return {
        ...(await this.calls.home(q, me)),
        practices: n!.practices,
        stories: n!.stories,
        saved: n!.saved,
        toCheck: n!.waiting,
        parts: parts.map((p) => ({
          practiceId: p.id,
          average: p.average,
          jobTitle: p.job_title,
          createdAt: iso(p.created_at),
        })),
        storiesWithCues: n!.cued,
        covered: covered!,
        practisedAt: practised.map((r) => iso(r.at)),
        recent: recent.map((r) => ({
          practiceId: r.practice_id as string,
          question: r.text as string,
          covered: ((r.feedback as { covered?: unknown[] } | null)?.covered ?? []).length,
          saved: r.saved_at !== null,
          createdAt: iso(r.created_at),
        })),
        calls: n!.calls,
        lastCall: call
          ? {
              id: call.id,
              title: call.title,
              headline: call.remarks.headline,
              well: call.remarks.well[0]?.title ?? "",
              improve: call.remarks.improve[0]?.title ?? "",
              createdAt: iso(call.created_at),
            }
          : null,
        attention,
      };
    });
  }
}
