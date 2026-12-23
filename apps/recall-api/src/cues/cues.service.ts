import { Inject, Injectable } from "@nestjs/common";
import { type Cue, type CueCard, CueFrom, CueInput } from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { Once, Providers } from "../providers.js";
import { need } from "../settings.js";
import { take } from "../usage.js";

const toCue = (r: Row): Cue => ({
  id: r.id as string,
  title: r.title as string,
  question: r.question as string,
  basis: r.basis as Cue["basis"],
  cards: r.cards as CueCard[],
  story: r.story as string,
  updatedAt: iso(r.updated_at),
});

@Injectable()
export class CuesService {
  private readonly once = new Once();
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
  ) {}

  async list(me: Account, search = ""): Promise<Cue[]> {
    const find = search.trim().slice(0, 100).toLowerCase();
    const rows = await this.db.as(me.id, (q) =>
      q.query(
        `select * from cues where account_id = $1 and ($2 = '' or position($2 in lower(title || ' ' || question || ' ' || story || ' ' || cards::text)) > 0)
         order by updated_at desc, id limit 200`,
        [me.id, find],
      ),
    );
    return rows.map(toCue);
  }

  /** Cards in the person's own words; there is always at least one. */
  async cards(me: Account, title: string, text: string): Promise<CueCard[]> {
    const { result } = await this.providers.think(me, (b) => b.cues(title, text));
    if (result.length) return result;
    const plain = await new RulesBrain().cues(title, text);
    return plain.length ? plain : [{ label: "Say first", words: title.slice(0, 80), details: [] }];
  }

  fromItem(me: Account, body: unknown): Promise<Cue> {
    const { itemId } = read(CueFrom, body);
    return this.once.run(`${me.id}:${itemId}`, async () => {
      const [item, had] = await this.db.as(me.id, async (q) => [
        (
          await q.query<{ title: string; body: string }>(
            "select title, body from items where id = $1 and account_id = $2 and state = 'kept'",
            [itemId, me.id],
          )
        )[0],
        (await q.query("select * from cues where item_id = $1 and account_id = $2", [itemId, me.id]))[0],
      ]);
      if (!item) throw notFound("That item");
      if (had) return toCue(had);
      if (!item.body.trim())
        throw new ApiProblem(400, "NEEDS_STORY", "Add a few words about what happened first, then make cues from it.");
      await this.db.as(me.id, async (q) => {
        await need(q, me, "cues");
        await take(q, me, "cue");
      });
      const cards = await this.cards(me, item.title, item.body);
      return this.db.as(me.id, async (q) => {
        // Still kept? It may have been removed while the cues were being written.
        if (
          !(
            await q.query("select 1 from items where id = $1 and account_id = $2 and state = 'kept' for update", [
              itemId,
              me.id,
            ])
          ).length
        )
          throw notFound("That item");
        const [row] = await q.query(
          `insert into cues (account_id, item_id, title, basis, cards, story) values ($1, $2, $3, 'memory', $4::jsonb, $5)
           on conflict (account_id, item_id) do update set updated_at = cues.updated_at returning *`,
          [me.id, itemId, item.title, JSON.stringify(cards), item.body],
        );
        return toCue(row!);
      });
    });
  }

  /** The saved answer to a question is the one with cues, so saving another attempt replaces them. */
  async replaceForAnswer(
    q: Q,
    me: Account,
    a: { answerId: string; questionId: string; title: string; question: string; fromMemory: boolean; text: string },
    cards: CueCard[],
  ) {
    await q.query(
      "delete from cues where account_id = $1 and answer_id in (select id from answers where question_id = $2)",
      [me.id, a.questionId],
    );
    await q.query(
      `insert into cues (account_id, answer_id, title, question, basis, cards, story) values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [
        me.id,
        a.answerId,
        a.title.slice(0, 200),
        a.question,
        a.fromMemory ? "memory" : "none",
        JSON.stringify(cards),
        a.text,
      ],
    );
  }

  async edit(me: Account, id: string, body: unknown): Promise<Cue> {
    const c = read(CueInput, body);
    const [row] = await this.db.as(me.id, (q) =>
      q.query(
        "update cues set title = $3, cards = $4::jsonb, updated_at = now() where id = $1 and account_id = $2 returning *",
        [id, me.id, c.title, JSON.stringify(c.cards)],
      ),
    );
    if (!row) throw notFound("That cue");
    return toCue(row);
  }
  async remove(me: Account, id: string): Promise<void> {
    const rows = await this.db.as(me.id, (q) =>
      q.query("delete from cues where id = $1 and account_id = $2 returning id", [id, me.id]),
    );
    if (!rows.length) throw notFound("That cue");
  }
}
