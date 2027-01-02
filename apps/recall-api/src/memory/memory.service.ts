import { Inject, Injectable } from "@nestjs/common";
import {
  FileInput,
  SCRIPT_MAX,
  ScriptFileInput,
  type ScriptText,
  type ImportRecord,
  type ImportResult,
  type Item,
  ItemInput,
  ItemQuery,
  ItemStateInput,
  KeepInput,
  type MemoryCounts,
  type Page,
  PasteInput,
} from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { take } from "../usage.js";
import { readFile } from "./files.js";
import { contentHash, fingerprint, ITEM_COLUMNS, toItem } from "./items.js";
import { SortWorker } from "./sort-worker.js";

const toImport = (r: Row): ImportRecord => ({
  id: r.id as string,
  kind: r.kind as ImportRecord["kind"],
  label: r.label as string,
  status: r.status as ImportRecord["status"],
  problem: r.problem as string | null,
  itemCount: Number(r.item_count),
  createdAt: iso(r.created_at),
});
const like = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;

/** Someone who selects by hand may bring along the marks that draw the AI app's copy box. They are not their history. */
const withoutBox = (text: string) => text.replace(/^[ \t]*(`{3,}|~{3,})[ \t]*[\w-]*[ \t]*\r?\n?/gm, "");

@Injectable()
export class MemoryService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(SortWorker) private readonly worker: SortWorker,
  ) {}

  // ── Bringing history in ───────────────────────────────────────────────────

  async paste(me: Account, body: unknown): Promise<ImportResult> {
    const { text, source } = read(PasteInput, body);
    return this.queue(me, "paste", source, withoutBox(text.replaceAll("\0", "")));
  }
  async file(me: Account, body: unknown): Promise<ImportResult> {
    const parsed = FileInput.safeParse(body);
    if (!parsed.success) {
      const message = parsed.error.issues.find((i) => i.path[0] === "data")?.message ?? "Choose a file";
      throw new ApiProblem(400, "CHECK_FILE", message, { file: message });
    }
    const { name, data, as } = parsed.data;
    return this.queue(me, as === "cv" ? "cv" : "file", name, await readFile(name, data));
  }

  /** A CV that is also kept for calls. */
  fromCv(me: Account, name: string, words: string): Promise<ImportResult> {
    return this.queue(me, "cv", name, words);
  }

  /** The words of a script, for the video recorder. Read and let go: nothing is saved. */
  async script(body: unknown): Promise<ScriptText> {
    const parsed = ScriptFileInput.safeParse(body);
    if (!parsed.success) throw new ApiProblem(400, "CHECK_FILE", parsed.error.issues[0]?.message ?? "Choose a file");
    const text = await readFile(parsed.data.name, parsed.data.data);
    if (text.length > SCRIPT_MAX)
      throw new ApiProblem(400, "CHECK_FILE", "That script is longer than the longest video. Send a shorter one.");
    return { text };
  }

  /** Sent by an AI app the person allowed. It waits for them like everything else. */
  async fromApp(me: Account, app: string, text: string): Promise<ImportResult> {
    return this.queue(me, "app", app, text.replaceAll("\0", ""));
  }

  private async queue(
    me: Account,
    kind: "paste" | "file" | "cv" | "app",
    label: string,
    text: string,
  ): Promise<ImportResult> {
    const hash = contentHash(text);
    const result = await this.db.as(me.id, async (q) => {
      // A text that failed before gets a fresh start; one that worked, or is on its way, is left alone.
      const [made] = await q.query(
        `insert into imports (account_id, kind, label, content_hash, raw_text) values ($1, $2, $3, $4, $5)
         on conflict (account_id, content_hash) do update set status = 'queued', attempts = 0, problem = null, run_after = now(), raw_text = excluded.raw_text
         where imports.status = 'failed' returning *`,
        [me.id, kind, label, hash, text],
      );
      if (made) {
        await take(q, me, "sort");
        return { import: toImport(made), repeated: false };
      }
      const [was] = await q.query("select * from imports where account_id = $1 and content_hash = $2", [me.id, hash]);
      return { import: toImport(was!), repeated: true };
    });
    if (!result.repeated) this.worker.kick();
    return result;
  }

  async imports(me: Account): Promise<ImportRecord[]> {
    return (
      await this.db.as(me.id, (q) =>
        q.query("select * from imports where account_id = $1 order by created_at desc limit 20", [me.id]),
      )
    ).map(toImport);
  }
  /** One import, or the newest one an AI app sent. */
  async importFor(me: Account, id: string | undefined): Promise<ImportRecord | null> {
    const [row] = await this.db.as(me.id, (q) =>
      q.query(
        `select * from imports where account_id = $1 and (case when $2::uuid is null then kind = 'app' else id = $2 end)
         order by created_at desc limit 1`,
        [me.id, id ?? null],
      ),
    );
    return row ? toImport(row) : null;
  }
  async retry(me: Account, id: string): Promise<ImportRecord> {
    const [row] = await this.db.as(me.id, async (q) => {
      const rows = await q.query(
        "update imports set status = 'queued', attempts = 0, problem = null, run_after = now() where id = $1 and account_id = $2 and status = 'failed' and raw_text is not null returning *",
        [id, me.id],
      );
      if (rows.length) await take(q, me, "sort");
      return rows;
    });
    if (!row) throw notFound("That upload");
    this.worker.kick();
    return toImport(row);
  }

  // ── Checking items ────────────────────────────────────────────────────────

  async items(me: Account, query: unknown): Promise<Page<Item>> {
    const { state, kind, search, page, pageSize } = read(ItemQuery, query);
    const where = `i.account_id = $1 and (case when $2::text is null then i.state <> 'removed' else i.state = $2 end)
      and ($3::text is null or i.kind = $3)
      and ($4 = '' or i.title ilike $5 or i.body ilike $5 or i.organisation ilike $5)`;
    const params = [me.id, state ?? null, kind ?? null, search, like(search)];
    return this.db.as(me.id, async (q) => {
      const [count] = await q.query<{ n: number }>(`select count(*)::int as n from items i where ${where}`, params);
      const total = count!.n;
      // Items to look at twice come first, then newest first.
      const rows = await q.query(
        `select ${ITEM_COLUMNS} from items i where ${where}
         order by (i.state = 'waiting') desc, (i.state = 'waiting' and i.check_reason is not null) desc, i.created_at desc, i.id limit $6 offset $7`,
        [...params, pageSize, (page - 1) * pageSize],
      );
      return { items: rows.map(toItem), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
    });
  }
  async counts(me: Account): Promise<MemoryCounts> {
    const [r] = await this.db.as(me.id, (q) =>
      q.query<MemoryCounts>(
        `select count(*) filter (where state = 'waiting')::int as waiting, count(*) filter (where state = 'kept')::int as kept,
                count(*) filter (where state <> 'removed')::int as "all" from items where account_id = $1`,
        [me.id],
      ),
    );
    return r!;
  }
  private async one(q: Q, me: Account, id: string): Promise<Item> {
    const [row] = await q.query(`select ${ITEM_COLUMNS} from items i where i.id = $1 and i.account_id = $2`, [
      id,
      me.id,
    ]);
    if (!row) throw notFound("That item");
    return toItem(row);
  }
  async item(me: Account, id: string): Promise<Item> {
    return this.db.as(me.id, (q) => this.one(q, me, id));
  }

  add(me: Account, body: unknown): Promise<Item> {
    return this.db.as(me.id, (q) => this.addWith(q, me, body));
  }
  /** Inside someone else's transaction, so the item and what it was added for are saved together. */
  async addWith(q: Q, me: Account, body: unknown): Promise<Item> {
    const i = read(ItemInput, body);
    const [row] = await q.query<{ id: string }>(
      `insert into items (account_id, kind, title, body, organisation, period, origin, origin_label, certainty, state, fingerprint)
       values ($1, $2, $3, $4, $5, $6, 'typed', 'You', 'told', 'kept', $7)
       on conflict (account_id, fingerprint) do update set state = 'kept', body = excluded.body, origin = 'typed', origin_label = 'You', certainty = 'told', check_reason = null
       where items.state = 'removed' returning id`,
      [me.id, i.kind, i.title, i.body, i.organisation, i.period, fingerprint(i)],
    );
    if (!row)
      throw new ApiProblem(409, "ALREADY_THERE", "You already have an item with this title.", {
        title: "You already have an item with this title",
      });
    return this.one(q, me, row.id);
  }
  /** Putting an item in your own words is also saying it is true, so it is kept. */
  async edit(me: Account, id: string, body: unknown): Promise<Item> {
    const i = read(ItemInput, body);
    return this.db.as(me.id, async (q) => {
      await q.query(
        `update items set kind = $3, title = $4, body = $5, organisation = $6, period = $7, state = 'kept', check_reason = null, edited_at = now()
         where id = $1 and account_id = $2`,
        [id, me.id, i.kind, i.title, i.body, i.organisation, i.period],
      );
      return this.one(q, me, id);
    });
  }
  async setState(me: Account, id: string, body: unknown): Promise<Item> {
    const { state } = read(ItemStateInput, body);
    return this.db.as(me.id, async (q) => {
      await q.query("update items set state = $3 where id = $1 and account_id = $2", [id, me.id, state]);
      if (state !== "kept") await q.query("delete from cues where item_id = $1 and account_id = $2", [id, me.id]);
      return this.one(q, me, id);
    });
  }
  async keep(me: Account, body: unknown): Promise<{ kept: number }> {
    const { ids } = read(KeepInput, body);
    const rows = await this.db.as(me.id, (q) =>
      q.query(
        "update items set state = 'kept' where account_id = $1 and id = any($2::uuid[]) and state = 'waiting' returning id",
        [me.id, ids],
      ),
    );
    return { kept: rows.length };
  }

  /** Forgets everything Recall knows. Imports go first, so one being sorted right now cannot add anything after. */
  async forget(me: Account): Promise<void> {
    await this.db.as(me.id, async (q) => {
      for (const table of ["imports", "items", "shares", "cvs", "call_details"])
        await q.query(`delete from ${table} where account_id = $1`, [me.id]);
    });
  }
}
