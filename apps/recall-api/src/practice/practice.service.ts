import { Inject, Injectable } from "@nestjs/common";
import {
  type Answer,
  AnswerInput,
  type Feedback,
  type Page,
  type Practice,
  PracticeInput,
  type PracticeSummary,
  type Question,
} from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import type { KnownItem, NewQuestion, QuestionInput } from "../brain/brain.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { CuesService } from "../cues/cues.service.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { spend } from "../passes/passes.service.js";
import { notFound, read } from "../problem.js";
import { Once, Providers } from "../providers.js";
import { need, readSettings } from "../settings.js";
import { take } from "../usage.js";

const ITEM = "id, kind, title, body, organisation, period";
const SUMMARY = `p.id, p.job_title, p.company, p.finished_at, p.created_at,
  (select count(*)::int from questions q where q.practice_id = p.id) as questions,
  (select count(distinct a.question_id)::int from answers a join questions q on q.id = a.question_id where q.practice_id = p.id) as answered`;
const toSummary = (r: Row): PracticeSummary => ({
  id: r.id as string,
  jobTitle: r.job_title as string,
  company: r.company as string,
  questionCount: Number(r.questions),
  answeredCount: Number(r.answered),
  finished: r.finished_at !== null,
  createdAt: iso(r.created_at),
});

/** Words the speech engine should listen for: names from this job and from the person's kept items. */
export function hintWords(
  company: string,
  jobText: string,
  items: { kind: string; title: string; organisation: string }[],
): string[] {
  const named = [...jobText.matchAll(/(?<=[a-z,;(]\s)([A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#])/g)].map((m) => m[1]!);
  const all = [
    company,
    ...items.map((i) => i.organisation),
    ...items.filter((i) => i.kind === "skill").map((i) => i.title),
    ...named,
  ];
  const seen = new Set<string>();
  return all
    .map((w) => w.replaceAll(",", " ").replace(/\s+/g, " ").trim())
    .filter((w) => w.length > 1 && w.length <= 40 && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()))
    .slice(0, 50);
}

@Injectable()
export class PracticeService {
  private readonly once = new Once();
  private readonly rules = new RulesBrain();
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(CuesService) private readonly cues: CuesService,
  ) {}

  private byKey(me: Account, table: "practices" | "answers", key: string) {
    return this.db.as(
      me.id,
      async (q) =>
        (
          await q.query<{ id: string }>(`select id from ${table} where account_id = $1 and request_key = $2`, [
            me.id,
            key,
          ])
        )[0],
    );
  }

  async create(me: Account, body: unknown): Promise<Practice> {
    const input = read(PracticeInput, body);
    return this.once.run(`${me.id}:${input.key}`, async () => {
      const had = await this.byKey(me, "practices", input.key);
      if (had) return this.get(me, had.id);
      // Only what the person kept is ever used.
      const items = await this.db.as(me.id, async (q) => {
        await need(q, me, "practice");
        await take(q, me, "practice");
        await spend(q, me, "practice", input.key);
        return q.query<KnownItem>(
          `select ${ITEM} from items where account_id = $1 and state = 'kept' order by length(body) desc, created_at desc limit 80`,
          [me.id],
        );
      });
      const ask: QuestionInput = { ...input, items };
      const { result, by } = await this.providers.think(me, (b) => b.questions(ask));
      const questions = await this.fill(result, ask);
      const id = await this.db.as(me.id, async (q) => {
        const [p] = await q.query<{ id: string }>(
          `insert into practices (account_id, request_key, job_title, company, job_text, focus, written_by) values ($1, $2, $3, $4, $5, $6, $7)
           on conflict (account_id, request_key) do nothing returning id`,
          [me.id, input.key, input.jobTitle, input.company, input.jobText, input.focus, by],
        );
        if (!p) return undefined;
        const still = new Set(
          (await q.query<{ id: string }>("select id from items where account_id = $1 and state = 'kept'", [me.id])).map(
            (r) => r.id,
          ),
        );
        for (const [n, one] of questions.entries())
          await q.query(
            "insert into questions (account_id, practice_id, position, text, item_id, approach, say) values ($1, $2, $3, $4, $5, $6::jsonb, $7)",
            [
              me.id,
              p.id,
              n + 1,
              one.text,
              one.itemId && still.has(one.itemId) ? one.itemId : null,
              // A question about a kept item has no points of its own, so the same place keeps its cue words.
              JSON.stringify(one.itemId && one.cues ? { cues: one.cues } : one.approach),
              one.say,
            ],
          );
        return p.id;
      });
      return this.get(me, id ?? (await this.byKey(me, "practices", input.key))!.id);
    });
  }
  /** Exactly the number asked for: short answers from the AI are topped up from the standing questions. */
  private async fill(list: NewQuestion[], ask: QuestionInput): Promise<NewQuestion[]> {
    if (list.length >= ask.count) return list.slice(0, ask.count);
    const seen = new Set(list.map((q) => q.text.toLowerCase()));
    const more = (await this.rules.questions({ ...ask, count: 8 })).filter((q) => !seen.has(q.text.toLowerCase()));
    return [...list, ...more].slice(0, ask.count);
  }

  async list(me: Account, page: number, pageSize = 10): Promise<Page<PracticeSummary>> {
    return this.db.as(me.id, async (q) => {
      const [c] = await q.query<{ n: number }>("select count(*)::int as n from practices where account_id = $1", [
        me.id,
      ]);
      const rows = await q.query(
        `select ${SUMMARY} from practices p where p.account_id = $1 order by p.created_at desc, p.id limit $2 offset $3`,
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

  async get(me: Account, id: string): Promise<Practice> {
    return this.db.as(me.id, async (q) => {
      const [p] = await q.query(
        `select ${SUMMARY}, p.job_text, p.written_by from practices p where p.id = $1 and p.account_id = $2`,
        [id, me.id],
      );
      if (!p) throw notFound("That practice");
      const questions = await q.query(
        `select q.id, q.text, q.follows_id, q.approach, q.say, i.id as item_id, i.title as item_title, i.body as item_body
         from questions q left join items i on i.id = q.item_id and i.state = 'kept' where q.practice_id = $1 and q.account_id = $2 order by q.position`,
        [id, me.id],
      );
      const answers = await q.query(
        `select a.* from answers a join questions q on q.id = a.question_id where q.practice_id = $1 and a.account_id = $2 order by a.attempt`,
        [id, me.id],
      );
      const known = await q.query<{ kind: string; title: string; organisation: string }>(
        "select kind, title, organisation from items where account_id = $1 and state = 'kept' order by created_at desc limit 80",
        [me.id],
      );
      return {
        ...toSummary(p),
        jobText: p.job_text as string,
        writtenBy: p.written_by as Practice["writtenBy"],
        hints: hintWords(p.company as string, p.job_text as string, known),
        questions: questions.map((r): Question => ({
          id: r.id as string,
          text: r.text as string,
          followUp: r.follows_id !== null,
          item: r.item_id ? { id: r.item_id as string, title: r.item_title as string } : null,
          approach: Array.isArray(r.approach) ? (r.approach as string[]) : [],
          cues: Array.isArray(r.approach) ? {} : ((r.approach as { cues?: Question["cues"] }).cues ?? {}),
          // A follow-up has words of its own. Any other question about a kept item is answered by that item.
          say: (r.say as string) || ((r.item_body as string | null) ?? ""),
          answers: answers
            .filter((a) => a.question_id === r.id)
            .map((a): Answer => ({
              id: a.id as string,
              attempt: Number(a.attempt),
              text: a.text as string,
              seconds: Number(a.seconds),
              how: a.how as Answer["how"],
              feedback: a.feedback as Feedback | null,
              feedbackBy: a.feedback_by as Answer["feedbackBy"],
              saved: a.saved_at !== null,
              createdAt: iso(a.created_at),
            })),
        })),
      };
    });
  }

  private async question(q: Q, me: Account, id: string, lock = false) {
    const [r] = await q.query<{
      id: string;
      practice_id: string;
      follows_id: string | null;
      position: string;
      text: string;
      item_id: string | null;
      job_title: string;
    }>(
      `select q.*, p.job_title from questions q join practices p on p.id = q.practice_id where q.id = $1 and q.account_id = $2 ${lock ? "for update of q" : ""}`,
      [id, me.id],
    );
    if (!r) throw notFound("That question");
    return r;
  }

  /** `onPart` hears each finished piece of feedback while the rest is still being written. */
  async answer(
    me: Account,
    questionId: string,
    body: unknown,
    onPart?: (part: Partial<Feedback>) => void,
  ): Promise<Practice> {
    const input = read(AnswerInput, body);
    return this.once.run(`${me.id}:${input.key}`, async () => {
      const { question, item, had } = await this.db.as(me.id, async (q) => {
        const question = await this.question(q, me, questionId);
        const had =
          (await q.query("select 1 from answers where account_id = $1 and request_key = $2", [me.id, input.key]))
            .length > 0;
        if (!had) await take(q, me, "answer");
        const [item] = question.item_id
          ? await q.query<KnownItem>(`select ${ITEM} from items where id = $1 and account_id = $2 and state = 'kept'`, [
              question.item_id,
              me.id,
            ])
          : [];
        return { question, item: item ?? null, had };
      });
      if (had) return this.get(me, question.practice_id);
      const { result, by } = await this.providers.think(me, (b) =>
        b.feedback(
          {
            jobTitle: question.job_title,
            question: question.text,
            answer: input.text,
            seconds: input.seconds,
            item,
          },
          onPart,
        ),
      );
      const { followUp, followUpSay, ...feedback } = result;
      await this.db.as(me.id, async (q) => {
        await this.question(q, me, questionId, true);
        await q.query(
          `insert into answers (account_id, question_id, request_key, attempt, text, seconds, how, feedback, feedback_by)
           select $1, $2, $3, coalesce(max(attempt), 0) + 1, $4, $5, $6, $7::jsonb, $8 from answers where question_id = $2
           on conflict (account_id, request_key) do nothing`,
          [me.id, questionId, input.key, input.text, input.seconds, input.how, JSON.stringify(feedback), by],
        );
        // One follow-up a question, like a person would ask; never a follow-up to a follow-up, and none when asked to keep to the set questions.
        if (followUp && input.followUp && !question.follows_id)
          await q.query(
            "insert into questions (account_id, practice_id, follows_id, position, text, item_id, say) values ($1, $2, $3, $4::numeric + 0.5, $5, $6, $7) on conflict (follows_id) do nothing",
            [me.id, question.practice_id, questionId, question.position, followUp, item?.id ?? null, followUpSay],
          );
      });
      return this.get(me, question.practice_id);
    });
  }

  /** Saves one answer a question, and turns it into cues for the cue screen. */
  async save(me: Account, answerId: string): Promise<Practice> {
    return this.once.run(`${me.id}:save:${answerId}`, async () => {
      const makeCues = me.isDemo || (await this.db.as(me.id, readSettings)).settings.features.cues;
      const [a] = await this.db.as(me.id, (q) =>
        q.query<{
          text: string;
          saved_at: unknown;
          question_id: string;
          question: string;
          practice_id: string;
          item_title: string | null;
        }>(
          `select a.text, a.saved_at, a.question_id, q.text as question, q.practice_id, i.title as item_title
           from answers a join questions q on q.id = a.question_id left join items i on i.id = q.item_id where a.id = $1 and a.account_id = $2`,
          [answerId, me.id],
        ),
      );
      if (!a) throw notFound("That answer");
      if (a.saved_at) return this.get(me, a.practice_id);
      const title = a.item_title ?? a.question;
      const cards = makeCues ? await this.cues.cards(me, title, a.text) : null;
      await this.db.as(me.id, async (q) => {
        await this.question(q, me, a.question_id, true);
        await q.query(
          "update answers set saved_at = null where question_id = $1 and account_id = $2 and saved_at is not null",
          [a.question_id, me.id],
        );
        await q.query("update answers set saved_at = now() where id = $1 and account_id = $2", [answerId, me.id]);
        if (!cards) return;
        await this.cues.replaceForAnswer(
          q,
          me,
          {
            answerId,
            questionId: a.question_id,
            title,
            question: a.question,
            fromMemory: a.item_title !== null,
            text: a.text,
          },
          cards,
        );
      });
      return this.get(me, a.practice_id);
    });
  }

  async finish(me: Account, id: string): Promise<Practice> {
    await this.db.as(me.id, (q) =>
      q.query("update practices set finished_at = coalesce(finished_at, now()) where id = $1 and account_id = $2", [
        id,
        me.id,
      ]),
    );
    return this.get(me, id);
  }
}
