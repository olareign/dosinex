import { Inject, Injectable } from "@nestjs/common";
import {
  BeatInput,
  type BeatReply,
  type Call,
  type CallHelp,
  CallInput,
  type CallMoment,
  type CallSummary,
  EndCallInput,
  HelpInput,
  type Page,
  type Practice,
  type Remarks,
} from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import type { KnownItem } from "../brain/brain.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { hintWords, PracticeService } from "../practice/practice.service.js";
import { countTime, spend } from "../passes/passes.service.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { Once, Providers } from "../providers.js";
import { need } from "../settings.js";
import { take, takeHelp } from "../usage.js";

const SUMMARY = `c.*, (select count(*)::int from call_moments m where m.call_id = c.id) as helped`;
const toSummary = (r: Row): CallSummary => ({
  id: r.id as string,
  kind: r.kind as CallSummary["kind"],
  title: r.title as string,
  company: r.company as string,
  seconds: Number(r.seconds),
  ended: r.ended_at !== null,
  helped: Number(r.helped),
  headline: (r.remarks as Remarks | null)?.headline ?? "",
  createdAt: iso(r.created_at),
});
const toMoment = (r: Row): CallMoment => ({
  id: r.id as string,
  question: r.question as string,
  basis: r.basis as CallMoment["basis"],
  item: r.item_id ? { id: r.item_id as string, title: r.item_title as string } : null,
  points: r.points as string[],
  say: r.say as string,
  writtenBy: r.written_by as CallMoment["writtenBy"],
  createdAt: iso(r.created_at),
});
/** The sample asks three questions; a few more can be typed. */
const SAMPLE_HELP = 8;
/** Enough was said to have an opinion about. */
const ENOUGH = 60;

/**
 * Help during a real call, and the remarks after it. The sound never comes here, and what was said is used and let go:
 * only the questions, the help and the remarks are stored.
 */
@Injectable()
export class CallsService {
  private readonly once = new Once();
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(PracticeService) private readonly practices: PracticeService,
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
      await take(q, me, "call");
      const [made] = await q.query<{ id: string }>(
        `insert into calls (account_id, request_key, kind, title, company, about, sample) values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (account_id, request_key) do nothing returning id`,
        [me.id, input.key, input.kind, input.title, input.company, input.about, input.sample],
      );
      // The sample call is made up and listens to nothing, so it is free.
      if (made && !input.sample) await spend(q, me, "call", made.id);
      return made?.id ?? (await had())!;
    });
    return this.get(me, id);
  }

  list(me: Account, page: number, pageSize = 10): Promise<Page<CallSummary>> {
    return this.db.as(me.id, async (q) => {
      const [c] = await q.query<{ n: number }>("select count(*)::int as n from calls where account_id = $1", [me.id]);
      const rows = await q.query(
        `select ${SUMMARY} from calls c where c.account_id = $1 order by c.created_at desc, c.id limit $2 offset $3`,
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
      return {
        ...toSummary(c),
        about: c.about as string,
        sample: c.sample as boolean,
        moments: moments.map(toMoment),
        remarks: c.remarks as Remarks | null,
        remarksBy: c.remarks_by as Call["remarksBy"],
        hints: hintWords(c.company as string, c.about as string, await this.items(q, me)),
      };
    });
  }

  private async one(q: Q, me: Account, id: string, lock = false): Promise<Row> {
    const [c] = await q.query(
      `select ${SUMMARY} from calls c where c.id = $1 and c.account_id = $2 ${lock ? "for update of c" : ""}`,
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
    return this.once.run(`${me.id}:${input.key}`, async () => {
      const moment = (q: Q) =>
        q.query(
          `select m.*, i.title as item_title from call_moments m left join items i on i.id = m.item_id
            where m.account_id = $1 and m.request_key = $2`,
          [me.id, input.key],
        );
      const { had, call, items } = await this.db.as(me.id, async (q) => {
        const call = await this.one(q, me, id);
        const [had] = await moment(q);
        if (!had && call.ended_at) throw new ApiProblem(409, "ENDED", "That call has ended. Start a new one.");
        if (!had) {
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
        return { had, call, items: had ? [] : await this.items(q, me) };
      });
      if (had) return toMoment(had);
      const { result, by } = await this.providers.think(me, (b) =>
        b.help(
          {
            kind: call.kind as CallSummary["kind"],
            title: call.title as string,
            company: call.company as string,
            about: call.about as string,
            items,
            lines: input.lines,
            asked: input.asked,
          },
          onPart,
        ),
      );
      if (!result) return null;
      const [saved] = await this.db.as(me.id, async (q) => {
        await q.query(
          `insert into call_moments (account_id, call_id, request_key, question, item_id, basis, points, say, written_by)
           values ($1, $2, $3, $4, (select id from items where id = $5 and account_id = $1), $6, $7::jsonb, $8, $9)
           on conflict (account_id, request_key) do nothing`,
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
          ],
        );
        return moment(q);
      });
      return toMoment(saved!);
    });
  }

  /** While listening, the browser says every half minute how long it has listened. */
  async beat(me: Account, id: string, body: unknown): Promise<BeatReply> {
    const { seconds } = read(BeatInput, body);
    return this.db.as(me.id, async (q) => {
      const call = await this.one(q, me, id);
      if (call.sample || call.ended_at) return { secondsLeft: null };
      await q.query("update calls set seconds = greatest(seconds, $3) where id = $1 and account_id = $2", [
        id,
        me.id,
        seconds,
      ]);
      return { secondsLeft: await countTime(q, me, id, seconds) };
    });
  }

  /** Ends the call and writes the remarks. The words are read here once and not stored. */
  async end(me: Account, id: string, body: unknown): Promise<Call> {
    const input = read(EndCallInput, body);
    return this.once.run(`${me.id}:end:${id}`, async () => {
      const { call, items } = await this.db.as(me.id, async (q) => ({
        call: await this.one(q, me, id),
        items: await this.items(q, me),
      }));
      if (call.ended_at) return this.get(me, id);
      const enough = input.lines.reduce((n, l) => n + l.text.length, 0) >= ENOUGH;
      const made = enough
        ? await this.providers.think(me, (b) =>
            b.remarks({
              kind: call.kind as CallSummary["kind"],
              title: call.title as string,
              company: call.company as string,
              about: call.about as string,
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
        if (!call.sample) await countTime(q, me, id, input.seconds);
      });
      return this.get(me, id);
    });
  }

  /** The questions worth another try, as an ordinary practice. Pressing twice opens the same one. */
  async practise(me: Account, id: string): Promise<Practice> {
    const key = `call:${id}`;
    const practiceId = await this.db.as(me.id, async (q) => {
      const c = await this.one(q, me, id, true);
      const [had] = await q.query<{ id: string }>(
        "select id from practices where account_id = $1 and request_key = $2",
        [me.id, key],
      );
      if (had) return had.id;
      const all = (c.remarks as Remarks | null)?.questions ?? [];
      const chosen = (all.some((x) => x.again) ? all.filter((x) => x.again) : all).slice(0, 8);
      if (!chosen.length) throw new ApiProblem(400, "NO_QUESTIONS", "No questions were heard on this call.");
      await need(q, me, "practice");
      await take(q, me, "practice");
      const [p] = await q.query<{ id: string }>(
        `insert into practices (account_id, request_key, job_title, company, job_text, focus, written_by)
         values ($1, $2, $3, $4, $5, 'mixed', $6) returning id`,
        [me.id, key, c.title, c.company, c.about, c.remarks_by],
      );
      const moments = await q.query(
        "select question, item_id, basis, points from call_moments where call_id = $1 and account_id = $2",
        [id, me.id],
      );
      for (const [n, one] of chosen.entries()) {
        const helped = moments.find((m) => (m.question as string).toLowerCase() === one.question.toLowerCase());
        await q.query(
          "insert into questions (account_id, practice_id, position, text, item_id, approach) values ($1, $2, $3, $4, $5, $6::jsonb)",
          [
            me.id,
            p!.id,
            n + 1,
            one.question,
            helped?.item_id ?? null,
            JSON.stringify(helped?.basis === "none" ? (helped.points as string[]).slice(0, 3) : []),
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
