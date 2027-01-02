import { Inject, Injectable } from "@nestjs/common";
import {
  BeatInput,
  type BeatReply,
  type Call,
  type CallHelp,
  CallInput,
  type CallMoment,
  type CallSummary,
  type CodeAnswer,
  type CueCard,
  EndCallInput,
  GapInput,
  HelpInput,
  type Home,
  type Item,
  LiveDetails,
  type LikelyQuestion,
  mayBeAboutCode,
  MoveCallInput,
  OpenCallInput,
  type Page,
  type Picture,
  PlanCallInput,
  type PlannedCall,
  type Practice,
  RecodeInput,
  type Remarks,
  plainSay,
  showIn,
  SwapInput,
  type Talk,
  TryInput,
} from "@dosinex/recall";
import { ANSWER_CHOICE, type Speed, speedFor } from "@dosinex/recall/admin";
import type { Account } from "../auth/auth.js";
import type { KnownItem } from "../brain/brain.js";
import { checkCv } from "../cv-list/cvs.service.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { MemoryService } from "../memory/memory.service.js";
import { hintWords, PracticeService } from "../practice/practice.service.js";
import { countScreenshot, countTime, spend } from "../passes/passes.service.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { Once, Providers } from "../providers.js";
import { need, readSettings } from "../settings.js";
import { take, takeHelp, takeTry } from "../usage.js";

const SUMMARY = `c.*, (select count(*)::int from call_moments m where m.call_id = c.id) as helped,
  (select coalesce(json_agg(json_build_object('after', extract(epoch from m.created_at - coalesce(c.started_at, c.created_at)),
     'known', m.basis in ('memory', 'cv')) order by m.created_at), '[]') from call_moments m where m.call_id = c.id) as marks`;
/** The CV they chose. Its words are read only for one call at a time. */
const WITH_CV = `(select v.name from cvs v where v.id = c.cv_id) as cv_name, (select v.words from cvs v where v.id = c.cv_id) as cv`;
/** Everything but calls that are still ahead. */
const BEGUN = "(c.planned_for is null or c.started_at is not null)";
type Likely = { question: string; itemId: string | null; approach: string[]; say?: string };
const toSummary = (r: Row): CallSummary => ({
  id: r.id as string,
  kind: r.kind as CallSummary["kind"],
  title: r.title as string,
  company: r.company as string,
  seconds: Number(r.seconds),
  ended: r.ended_at !== null,
  helped: Number(r.helped),
  headline: (r.remarks as Remarks | null)?.headline ?? "",
  createdAt: iso(r.started_at ?? r.created_at),
  marks: (r.marks as { after: number; known: boolean }[]).map((m) => ({
    at: Math.min(1, Math.max(0, Number(m.after) / Math.max(1, Number(r.seconds)))),
    known: m.known,
  })),
  plannedFor: r.planned_for && !r.started_at ? iso(r.planned_for) : null,
});
const toMoment = (r: Row): CallMoment => ({
  id: r.id as string,
  question: r.question as string,
  basis: r.basis as CallMoment["basis"],
  item: r.item_id ? { id: r.item_id as string, title: r.item_title as string } : null,
  points: r.points as string[],
  say: r.say as string,
  ...(r.code ? { code: r.code as NonNullable<CallMoment["code"]> } : {}),
  writtenBy: r.written_by as CallMoment["writtenBy"],
  createdAt: iso(r.created_at),
});
/** The sample asks three questions; a few more can be typed. */
const SAMPLE_HELP = 8;
/** What an answer needs to know about the call. */
const about = (r: Row) => ({
  kind: r.kind as CallSummary["kind"],
  title: r.title as string,
  company: r.company as string,
  about: r.about as string,
  cv: (r.cv as string | null) ?? "",
});
/** How many earlier answers a follow-up may build on: all of a call, as far as the brain can fit them. */
const EARLIER = 200;
const ahead = (r: Row) => r.planned_for !== null && r.started_at === null;
/** The first bytes say what a file really is, whatever it was called. */
const SIGNS = { "image/jpeg": /^\/9j\//, "image/png": /^iVBORw0KGgo/, "image/webp": /^UklGR.{8}XRUJQ/ } as const;
const isPicture = (p: Picture) => SIGNS[p.type].test(p.data.slice(0, 40));
const notYet = () => new ApiProblem(409, "NOT_STARTED", "Start this call first.");
/** A story counts only while the person still keeps it. */
const ready = (r: Row, kept: Map<string, string>): LikelyQuestion[] =>
  (r.likely as Likely[]).map(({ question, itemId }) => ({
    question,
    item: itemId && kept.has(itemId) ? { id: itemId, title: kept.get(itemId)! } : null,
  }));
/** Help that came from the person's own work. */
const OWN = new Set(["memory", "cv"]);
/** Enough was said to have an opinion about. */
const ENOUGH = 60;

/**
 * Help during a real call, and the remarks after it. The sound never comes here. What was said is kept with the call
 * when it ends, for the person alone: no list and no admin page ever reads it, and it goes when the call is deleted.
 */
@Injectable()
export class CallsService {
  private readonly once = new Once();
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(PracticeService) private readonly practices: PracticeService,
    @Inject(MemoryService) private readonly memory: MemoryService,
  ) {}

  async start(me: Account, body: unknown): Promise<Call> {
    const input = read(CallInput, body);
    const id = await this.db.as(me.id, async (q) => {
      const had = async () =>
        (
          await q.query<{ id: string }>("select id from calls where account_id = $1 and request_key = $2", [
            me.id,
            input.key,
          ])
        )[0]?.id;
      const before = await had();
      if (before) return before;
      await need(q, me, "live");
      await checkCv(q, me, input.cvId);
      await take(q, me, "call");
      const [made] = await q.query<{ id: string }>(
        `insert into calls (account_id, request_key, kind, title, company, about, sample, cv_id) values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (account_id, request_key) do nothing returning id`,
        [me.id, input.key, input.kind, input.title, input.company, input.about, input.sample, input.cvId],
      );
      // The sample call is made up and listens to nothing, so it is free.
      if (made && !input.sample) await spend(q, me, "call", made.id);
      return made?.id ?? (await had())!;
    });
    this.warm(me, id);
    return this.get(me, id);
  }

  /** Writes a call down before it happens and works out what they are likely to ask. */
  async plan(me: Account, body: unknown): Promise<Call> {
    const input = read(PlanCallInput, body);
    return this.once.run(`${me.id}:plan:${input.key}`, async () => {
      const had = (q: Q) =>
        q.query<{ id: string }>("select id from calls where account_id = $1 and request_key = $2", [me.id, input.key]);
      const { before, items, cv } = await this.db.as(me.id, async (q) => {
        const [before] = await had(q);
        if (before) return { before, items: [], cv: "" };
        await need(q, me, "live");
        await checkCv(q, me, input.cvId);
        await take(q, me, "call");
        const [v] = await q.query<{ words: string }>("select words from cvs where id = $1 and account_id = $2", [
          input.cvId,
          me.id,
        ]);
        return { before, items: await this.items(q, me), cv: v?.words ?? "" };
      });
      if (before) return this.get(me, before.id);
      // Only interviews ask much the same things, so only for those are the questions worth guessing.
      const result =
        input.kind === "interview"
          ? (
              await this.providers.think(me, (b) =>
                b.questions({
                  jobTitle: input.title,
                  company: input.company,
                  jobText: input.about,
                  focus: "mixed",
                  count: 8,
                  items,
                  cv,
                }),
              )
            ).result
          : [];
      const known = new Set(items.map((i) => i.id));
      const likely = result.slice(0, 8).map((x): Likely => ({
        question: x.text,
        itemId: x.itemId && known.has(x.itemId) ? x.itemId : null,
        approach: x.approach,
        say: x.say,
      }));
      const id = await this.db.as(me.id, async (q) => {
        await q.query(
          `insert into calls (account_id, request_key, kind, title, company, about, planned_for, likely, cv_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9) on conflict (account_id, request_key) do nothing`,
          [
            me.id,
            input.key,
            input.kind,
            input.title,
            input.company,
            input.about,
            input.at,
            JSON.stringify(likely),
            input.cvId,
          ],
        );
        return (await had(q))[0]!.id;
      });
      return this.get(me, id);
    });
  }
  async move(me: Account, id: string, body: unknown): Promise<Call> {
    const { at } = read(MoveCallInput, body);
    await this.db.as(me.id, async (q) => {
      const c = await this.one(q, me, id, true);
      if (!ahead(c)) throw new ApiProblem(409, "STARTED", "That call has already started.");
      await q.query("update calls set planned_for = $3 where id = $1 and account_id = $2", [id, me.id, at]);
    });
    return this.get(me, id);
  }
  async details(me: Account, id: string, body: unknown): Promise<Call> {
    const input = read(LiveDetails, body);
    await this.db.as(me.id, async (q) => {
      const c = await this.one(q, me, id, true);
      if (ahead(c) || c.ended_at) throw new ApiProblem(409, "ENDED", "This call is not active.");
      await checkCv(q, me, input.cvId);
      await q.query(
        "update calls set title = $3, company = $4, about = $5, cv_id = $6 where id = $1 and account_id = $2",
        [id, me.id, input.title, input.company, input.about, input.cvId],
      );
    });
    return this.get(me, id);
  }
  /** The moment listening may begin, and the moment a pass is used. Pressing twice starts it once. */
  async open(me: Account, id: string, body: unknown): Promise<Call> {
    read(OpenCallInput, body);
    await this.db.as(me.id, async (q) => {
      const c = await this.one(q, me, id, true);
      if (!ahead(c)) return;
      await need(q, me, "live");
      await spend(q, me, "call", id);
      await q.query("update calls set started_at = now() where id = $1 and account_id = $2", [id, me.id]);
    });
    this.warm(me, id);
    return this.get(me, id);
  }
  /** Gets the AI ready for the first question while the person is still saying hello. Nobody waits for it. */
  private warm(me: Account, id: string): void {
    void (async () => {
      const brain = await this.providers.brain(me);
      if (!brain.warm) return;
      const { call, items, by } = await this.db.as(me.id, async (q) => ({
        call: await this.one(q, me, id),
        items: await this.items(q, me),
        by: await this.writers(q),
      }));
      if (!call.ended_at && !call.sample) await brain.warm({ ...about(call), items, by: by.questions });
    })().catch((err) => console.error("[help] could not get ready:", err instanceof Error ? err.name : "unknown"));
  }
  /**
   * Who writes the answers now, and how hard they think. Read each time, so an admin's choice counts from the next
   * question. `speed`: the one picked on the desktop card. It changes only the thinking, never the AI.
   */
  private async writers(q: Q, speed?: Speed) {
    const { settings } = await readSettings(q);
    return { ...ANSWER_CHOICE[settings.answers], thinking: speedFor(settings, speed) };
  }
  planned(me: Account): Promise<PlannedCall[]> {
    return this.db.as(me.id, (q) => this.plannedWith(q, me));
  }
  /** Calls still ahead, soonest first. One that was missed stays for a few hours, in case it starts late. */
  async plannedWith(q: Q, me: Account): Promise<PlannedCall[]> {
    const rows = await q.query(
      `select * from calls c where account_id = $1 and not ${BEGUN} and planned_for > now() - interval '3 hours'
        order by planned_for, id limit 20`,
      [me.id],
    );
    const kept = await this.kept(q, me);
    return rows.map((r) => ({
      id: r.id as string,
      kind: r.kind as PlannedCall["kind"],
      title: r.title as string,
      company: r.company as string,
      plannedFor: iso(r.planned_for),
      likely: ready(r, kept),
    }));
  }
  private async kept(q: Q, me: Account): Promise<Map<string, string>> {
    const rows = await q.query<{ id: string; title: string }>(
      "select id, title from items where account_id = $1 and state = 'kept'",
      [me.id],
    );
    return new Map(rows.map((r) => [r.id, r.title]));
  }

  /** What the home page shows about calls. The sample call is left out: it says nothing about them. */
  async home(q: Q, me: Account): Promise<Pick<Home, "next" | "open" | "helped" | "shows" | "recentCalls" | "gaps">> {
    const [next] = await this.plannedWith(q, me);
    const mine = "c.account_id = $1 and not c.sample";
    const [open] = await q.query<{ id: string; title: string }>(
      `select c.id, c.title from calls c where ${mine} and ${BEGUN} and c.ended_at is null
          and coalesce(c.started_at, c.created_at) > now() - interval '3 hours'
        order by coalesce(c.started_at, c.created_at) desc limit 1`,
      [me.id],
    );
    const [n] = await q.query<{ questions: number; known: number; seconds: number }>(
      `select count(m.id)::int as questions, (count(m.id) filter (where m.basis in ('memory', 'cv')))::int as known,
              (select coalesce(sum(c.seconds), 0)::int from calls c where ${mine}) as seconds
         from call_moments m join calls c on c.id = m.call_id where ${mine}`,
      [me.id],
    );
    const recent = await q.query(
      `select ${SUMMARY} from calls c where ${mine} and ${BEGUN} and c.ended_at is not null
        order by coalesce(c.started_at, c.created_at) desc, c.id limit 3`,
      [me.id],
    );
    const moments = await q.query(
      `select * from (select distinct on (lower(m.question)) m.*, i.title as item_title from call_moments m
          join calls c on c.id = m.call_id left join items i on i.id = m.item_id
         where ${mine} and m.basis = 'memory' order by lower(m.question), m.created_at desc) t
        order by created_at desc limit 3`,
      [me.id],
    );
    const shows = moments.map(toMoment).map(({ question, basis, item, points, say }) => ({
      question,
      basis,
      item,
      points,
      say: plainSay(say),
    }));
    if (!shows.length) {
      const cues = await q.query(
        "select title, question, cards from cues where account_id = $1 order by updated_at desc limit 3",
        [me.id],
      );
      for (const c of cues)
        shows.push({
          question: (c.question as string) || `Tell me about this: ${c.title as string}`,
          basis: "memory",
          item: null,
          points: (c.cards as CueCard[]).map((x) => x.words).slice(0, 4),
          say: "",
        });
    }
    const missed = await q.query<{ question: string }>(
      `select question from (select distinct on (lower(m.question)) m.question, m.created_at from call_moments m join calls c on c.id = m.call_id
         where ${mine} and m.basis = 'none' and m.item_id is null and m.created_at > now() - interval '60 days'
         order by lower(m.question), m.created_at desc) t order by created_at desc limit 3`,
      [me.id],
    );
    const gaps = new Map(
      [...(next?.likely.filter((x) => !x.item) ?? []), ...missed].map((x) => [x.question.toLowerCase(), x.question]),
    );
    return {
      next: next ?? null,
      open: open ?? null,
      helped: n!,
      shows,
      recentCalls: recent.map(toSummary),
      gaps: [...gaps.values()].slice(0, 3),
    };
  }

  /** Saves the person's own answer to a question, and uses it wherever that question is waiting for one. */
  fillGap(me: Account, body: unknown): Promise<Item> {
    const { question, title, body: words } = read(GapInput, body);
    return this.db.as(me.id, async (q) => {
      const item = await this.memory.addWith(q, me, { kind: "story", title, body: words });
      await q.query(
        `update call_moments set item_id = $2 where account_id = $1 and basis = 'none' and item_id is null
          and lower(question) = lower($3)`,
        [me.id, item.id, question],
      );
      await q.query(
        `update calls set likely = (select jsonb_agg(case when lower(x->>'question') = lower($3)
              then jsonb_set(x, '{itemId}', to_jsonb($2::text)) else x end order by n)
            from jsonb_array_elements(likely) with ordinality as t(x, n))
          where account_id = $1 and started_at is null and jsonb_array_length(likely) > 0`,
        [me.id, item.id, question],
      );
      return item;
    });
  }

  /** The help they would get for a question, without a call. Nothing about it is stored. */
  async tryOut(me: Account, body: unknown): Promise<CallHelp> {
    const { question } = read(TryInput, body);
    const { items, next, by } = await this.db.as(me.id, async (q) => {
      await need(q, me, "live");
      await takeTry(q, me);
      const [next] = await q.query(
        `select kind, title, company, about, (select words from cvs v where v.id = c.cv_id) as cv from calls c where account_id = $1 and not ${BEGUN}
          and planned_for > now() - interval '3 hours' order by planned_for limit 1`,
        [me.id],
      );
      return { items: await this.items(q, me), next, by: (await this.writers(q)).questions };
    });
    const { result } = await this.providers.think(me, (b) =>
      b.help({
        kind: (next?.kind as CallSummary["kind"]) ?? "interview",
        title: (next?.title as string) ?? "Interview",
        company: (next?.company as string) ?? "",
        about: (next?.about as string) ?? "",
        cv: (next?.cv as string | null) ?? "",
        items,
        lines: [{ who: "them", text: question }],
        asked: true,
        by,
      }),
    );
    if (!result) throw new ApiProblem(400, "NO_QUESTION", "Type it as a question, the way they would ask it.");
    return result;
  }

  list(me: Account, page: number, pageSize = 10): Promise<Page<CallSummary>> {
    return this.db.as(me.id, async (q) => {
      const [c] = await q.query<{ n: number }>(
        `select count(*)::int as n from calls c where account_id = $1 and ${BEGUN}`,
        [me.id],
      );
      const rows = await q.query(
        `select ${SUMMARY} from calls c where c.account_id = $1 and ${BEGUN}
          order by coalesce(c.started_at, c.created_at) desc, c.id limit $2 offset $3`,
        [me.id, pageSize, (page - 1) * pageSize],
      );
      return {
        items: rows.map(toSummary),
        total: c!.n,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(c!.n / pageSize)),
      };
    });
  }

  get(me: Account, id: string): Promise<Call> {
    return this.db.as(me.id, async (q) => {
      const c = await this.one(q, me, id);
      const moments = await q.query(
        `select m.*, i.title as item_title from call_moments m left join items i on i.id = m.item_id
          where m.call_id = $1 and m.account_id = $2 order by m.created_at, m.id`,
        [id, me.id],
      );
      const [talk] = await q.query<Talk>(
        "select lines, swapped from call_talks where call_id = $1 and account_id = $2",
        [id, me.id],
      );
      return {
        ...toSummary(c),
        about: c.about as string,
        cv: c.cv_id ? { id: c.cv_id as string, name: c.cv_name as string } : null,
        sample: c.sample as boolean,
        likely: ready(c, await this.kept(q, me)),
        moments: moments.map(toMoment),
        remarks: c.remarks as Remarks | null,
        remarksBy: c.remarks_by as Call["remarksBy"],
        hints: hintWords(
          c.company as string,
          `${c.about as string}\n${(c.cv as string | null) ?? ""}`,
          await this.items(q, me),
        ),
        talk: talk ?? null,
      };
    });
  }
  /** One microphone sometimes hears the two sides the wrong way round. */
  async swap(me: Account, id: string, body: unknown): Promise<Call> {
    const { swapped } = read(SwapInput, body);
    const rows = await this.db.as(me.id, (q) =>
      q.query("update call_talks set swapped = $3 where call_id = $1 and account_id = $2 returning call_id", [
        id,
        me.id,
        swapped,
      ]),
    );
    if (!rows.length) throw notFound("That conversation");
    return this.get(me, id);
  }

  private async one(q: Q, me: Account, id: string, lock = false): Promise<Row> {
    const [c] = await q.query(
      `select ${SUMMARY}, ${WITH_CV} from calls c where c.id = $1 and c.account_id = $2 ${lock ? "for update of c" : ""}`,
      [id, me.id],
    );
    if (!c) throw notFound("That call");
    return c;
  }
  /** Only what the person kept, and always in the same order, so the AI service can remember it between questions. */
  private items(q: Q, me: Account) {
    return q.query<KnownItem & { kind: string }>(
      `select id, kind, title, body, organisation, period from items where account_id = $1 and state = 'kept'
        order by length(body) desc, created_at desc, id limit 80`,
      [me.id],
    );
  }

  /** `onPart` hears each finished piece while the rest is still being written. Null: it was not a question after all. */
  async help(
    me: Account,
    id: string,
    body: unknown,
    onPart?: (part: Partial<CallHelp>) => void,
  ): Promise<CallMoment | null> {
    const input = read(HelpInput, body);
    if (input.picture && !isPicture(input.picture))
      throw new ApiProblem(400, "BAD_PICTURE", "That picture could not be read. Take it again.");
    return this.once.run(`${me.id}:${input.key}`, async () => {
      const moment = (q: Q) =>
        q.query(
          `select m.*, i.title as item_title from call_moments m left join items i on i.id = m.item_id
            where m.account_id = $1 and m.request_key = $2`,
          [me.id, input.key],
        );
      const asked = Date.now();
      // Asked for now, so its own look at the settings costs the person no time.
      const ready = this.providers.brain(me);
      ready.catch(() => undefined);
      const {
        had,
        call,
        items,
        before,
        earlier,
        by: writers,
      } = await this.db.as(me.id, async (q) => {
        const call = await this.one(q, me, id);
        const [had] = await moment(q);
        if (!had && ahead(call)) throw notYet();
        if (!had && call.ended_at) throw new ApiProblem(409, "ENDED", "That call has ended. Start a new one.");
        if (!had) {
          if (input.picture || input.seen.length) await need(q, me, "screenshots");
          await takeHelp(q, me);
          if (call.sample ? Number(call.helped) >= SAMPLE_HELP : (await countTime(q, me, id, 0)) === 0)
            throw new ApiProblem(
              403,
              "NEED_PASS",
              call.sample
                ? "That is all for the sample call. End it to see your remarks."
                : "Your live time is used up. End the call to see your remarks, or get another pass.",
            );
        }
        const past = had
          ? []
          : await q.query<{ question: string; say: string; basis: string; code: CodeAnswer | null }>(
              `select question, say, basis, code from call_moments where account_id = $1 and call_id = $2
                order by created_at desc, id limit 200`,
              [me.id, id],
            );
        // The exercise on their screen stays open for changes. A snippet under a spoken answer only until the next one.
        const last = input.picture ? undefined : past.find((m, n) => m.code && (n === 0 || m.basis === "screen"));
        return {
          had,
          call,
          items: had ? [] : await this.items(q, me),
          before: last && { question: last.question, language: last.code!.language, text: last.code!.text },
          earlier: past
            .slice(0, EARLIER)
            .reverse()
            .map((m) => ({
              question: m.question,
              say: plainSay(m.say),
              ...(m.code && { code: { language: m.code.language, text: m.code.text } }),
            })),
          by: await this.writers(q, input.speed),
        };
      });
      if (had) return toMoment(had);
      const began = Date.now();
      let heard = 0;
      let first = 0;
      // Code and screenshots are where a mistake costs most, so they may have a writer of their own.
      const writer =
        input.picture || ((before || input.seen.length) && mayBeAboutCode(input.lines))
          ? writers.screens
          : writers.questions;
      const { result, by } = await this.providers.think(
        me,
        (b) =>
          b.help(
            {
              ...about(call),
              items,
              lines: input.lines,
              asked: input.asked,
              picture: input.picture,
              sample: call.sample as boolean,
              prefer: input.prefer,
              before,
              earlier,
              seen: input.seen,
              by: writer,
              thinking: writers.thinking,
              field: input.field,
            },
            (part) => {
              heard ||= Date.now() - began;
              if (part.say) first ||= Date.now() - began;
              onPart?.(part);
            },
          ),
        ready,
      );
      if (!result && input.picture)
        throw by === "ai"
          ? new ApiProblem(
              422,
              "NOTHING_SEEN",
              "No question was found in that screenshot. Bring the question into view and take it again.",
            )
          : new ApiProblem(
              503,
              "NO_SIGHT",
              "The screenshot could not be read just now. Take it again, or type the question.",
            );
      if (!result) return null;
      // How long someone waited, and nothing about what was said.
      if (by === "ai")
        console.info(
          `[help]${input.picture ? " screenshot," : ""} ${writer.model}, ready ${began - asked} ms, question ${heard} ms, first words ${first || Date.now() - began} ms, all ${Date.now() - began} ms`,
        );
      const [saved] = await this.db.as(me.id, async (q) => {
        const [kept] = await q.query(
          `insert into call_moments (account_id, call_id, request_key, question, item_id, basis, points, say, written_by, code)
           values ($1, $2, $3, $4, (select id from items where id = $5 and account_id = $1), $6, $7::jsonb, $8, $9, $10::jsonb)
           on conflict (account_id, request_key) do nothing returning id`,
          [
            me.id,
            id,
            input.key,
            result.question,
            result.item?.id ?? null,
            result.basis,
            JSON.stringify(result.points),
            result.say,
            by,
            result.code ? JSON.stringify(result.code) : null,
          ],
        );
        // Only one that was answered, and once, however often it was sent.
        if (kept && input.picture && !call.sample) await countScreenshot(q, me, id);
        return moment(q);
      });
      return toMoment(saved!);
    });
  }

  /** Puts the code of an answer in another language on show. One already written comes back at once and costs nothing. */
  async recode(me: Account, id: string, body: unknown): Promise<CallMoment> {
    const { moment, language } = read(RecodeInput, body);
    return this.once.run(`${me.id}:code:${moment}`, async () => {
      /** Locked, so two changes at the same moment never lose one of them. */
      const one = async (q: Q) => {
        const [row] = await q.query(
          `select m.*, (select title from items i where i.id = m.item_id) as item_title from call_moments m
            where m.account_id = $1 and m.call_id = $2 and m.id = $3 and m.code is not null for update of m`,
          [me.id, id, moment],
        );
        if (!row) throw notFound("That answer");
        return row;
      };
      const keep = async (q: Q, row: Row, code: CodeAnswer) => {
        await q.query("update call_moments set code = $3::jsonb where id = $1 and account_id = $2", [
          moment,
          me.id,
          JSON.stringify(code),
        ]);
        return toMoment({ ...row, code });
      };
      const had = await this.db.as(me.id, async (q) => {
        const row = await one(q);
        const code = row.code as CodeAnswer;
        const shown = showIn(code, language);
        if (shown) return { done: await keep(q, row, shown) };
        const call = await this.one(q, me, id);
        if (call.ended_at) throw new ApiProblem(409, "ENDED", "That call has ended. Start a new one.");
        await need(q, me, "live");
        await takeHelp(q, me);
        return {
          from: { question: row.question as string, language: code.language, text: code.text },
          by: (await this.writers(q)).screens,
        };
      });
      if (had.done) return had.done;
      const { result } = await this.providers.think(me, (b) => b.recode(had.from, language, had.by));
      if (!result)
        throw new ApiProblem(503, "NOT_WRITTEN", `The ${language} version could not be written just now. Try again.`);
      return this.db.as(me.id, async (q) => {
        const row = await one(q);
        const was = row.code as CodeAnswer;
        const all = [{ language: was.language, text: was.text }, ...(was.others ?? [])];
        return keep(q, row, { language, text: result, others: all.filter((v) => v.language !== language) });
      });
    });
  }

  /** While listening, the browser says every half minute how long it has listened. */
  async beat(me: Account, id: string, body: unknown): Promise<BeatReply> {
    const { seconds } = read(BeatInput, body);
    return this.db.as(me.id, async (q) => {
      const call = await this.one(q, me, id);
      if (ahead(call)) throw notYet();
      if (call.sample || call.ended_at) return { secondsLeft: null };
      await q.query("update calls set seconds = greatest(seconds, $3) where id = $1 and account_id = $2", [
        id,
        me.id,
        seconds,
      ]);
      return { secondsLeft: await countTime(q, me, id, seconds) };
    });
  }

  /** Ends the call, writes the remarks and keeps what was said, for the person alone. */
  async end(me: Account, id: string, body: unknown): Promise<Call> {
    const input = read(EndCallInput, body);
    return this.once.run(`${me.id}:end:${id}`, async () => {
      const { call, items } = await this.db.as(me.id, async (q) => ({
        call: await this.one(q, me, id),
        items: await this.items(q, me),
      }));
      if (ahead(call)) throw notYet();
      if (call.ended_at) return this.get(me, id);
      const enough = input.lines.reduce((n, l) => n + l.text.length, 0) >= ENOUGH;
      const made = enough
        ? await this.providers.think(me, (b) =>
            b.remarks({
              ...about(call),
              items,
              lines: input.lines,
            }),
          )
        : null;
      await this.db.as(me.id, async (q) => {
        await q.query(
          `update calls set ended_at = now(), seconds = greatest(seconds, $3), remarks = $4::jsonb, remarks_by = $5
            where id = $1 and account_id = $2 and ended_at is null`,
          [id, me.id, input.seconds, made ? JSON.stringify(made.result) : null, made?.by ?? null],
        );
        if (input.lines.length)
          await q.query(
            `insert into call_talks (call_id, account_id, lines) values ($1, $2, $3::jsonb) on conflict (call_id) do nothing`,
            [id, me.id, JSON.stringify(input.lines)],
          );
        if (!call.sample) await countTime(q, me, id, input.seconds);
      });
      return this.get(me, id);
    });
  }

  /** The questions worth another try, as an ordinary practice. Pressing twice opens the same one. */
  async practise(me: Account, id: string): Promise<Practice> {
    const practiceId = await this.db.as(me.id, async (q) => {
      const c = await this.one(q, me, id, true);
      // One before the call and one after it.
      const key = ahead(c) ? `ready:${id}` : `call:${id}`;
      const [had] = await q.query<{ id: string }>(
        "select id from practices where account_id = $1 and request_key = $2",
        [me.id, key],
      );
      if (had) return had.id;
      const soon = ahead(c);
      const all = (c.remarks as Remarks | null)?.questions ?? [];
      const chosen = (
        soon ? (c.likely as Likely[]) : all.some((x) => x.again) ? all.filter((x) => x.again) : all
      ).slice(0, 8);
      if (!chosen.length) throw new ApiProblem(400, "NO_QUESTIONS", "No questions were heard on this call.");
      await need(q, me, "practice");
      await take(q, me, "practice");
      // Going over a call that happened is part of the call. Getting ready for one is a practice like any other.
      if (soon) await spend(q, me, "practice", key);
      const [p] = await q.query<{ id: string }>(
        `insert into practices (account_id, request_key, job_title, company, job_text, focus, written_by)
         values ($1, $2, $3, $4, $5, 'mixed', $6) returning id`,
        [me.id, key, c.title, c.company, c.about, c.remarks_by ?? "rules"],
      );
      const kept = await this.kept(q, me);
      const helpedWith: Likely[] = soon
        ? (c.likely as Likely[])
        : (
            await q.query(
              "select question, item_id, basis, points, say from call_moments where call_id = $1 and account_id = $2",
              [id, me.id],
            )
          ).map((m) => ({
            question: m.question as string,
            itemId: m.item_id as string | null,
            approach: !OWN.has(m.basis as string) ? (m.points as string[]).slice(0, 3) : [],
            say: !OWN.has(m.basis as string) ? plainSay(m.say as string) : "",
          }));
      for (const [n, one] of chosen.entries()) {
        const helped = helpedWith.find((m) => m.question.toLowerCase() === one.question.toLowerCase());
        await q.query(
          "insert into questions (account_id, practice_id, position, text, item_id, approach, say) values ($1, $2, $3, $4, $5, $6::jsonb, $7)",
          [
            me.id,
            p!.id,
            n + 1,
            one.question,
            helped?.itemId && kept.has(helped.itemId) ? helped.itemId : null,
            JSON.stringify(helped?.approach ?? []),
            helped?.say ?? "",
          ],
        );
      }
      return p!.id;
    });
    return this.practices.get(me, practiceId);
  }

  async remove(me: Account, id: string): Promise<void> {
    await this.db.as(me.id, (q) => q.query("delete from calls where id = $1 and account_id = $2", [id, me.id]));
  }
}
