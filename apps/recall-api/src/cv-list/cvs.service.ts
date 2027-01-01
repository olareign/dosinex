import { Inject, Injectable } from "@nestjs/common";
import { CV_MOST, CvInput, type CvSaved, type SavedCv } from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { readFile } from "../memory/files.js";
import { contentHash } from "../memory/items.js";
import { MemoryService } from "../memory/memory.service.js";
import { ApiProblem, notFound } from "../problem.js";
import { need } from "../settings.js";

const COLUMNS = "id, name, created_at";
const toCv = (r: Row): SavedCv => ({ id: r.id as string, name: r.name as string, createdAt: iso(r.created_at) });

/** The CVs a person uploaded, so each call can use the one that was sent for that job. */
@Injectable()
export class CvsService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(MemoryService) private readonly memory: MemoryService,
  ) {}

  list(me: Account): Promise<SavedCv[]> {
    return this.db.as(me.id, async (q) => {
      const rows = await q.query(`select ${COLUMNS} from cvs where account_id = $1 order by created_at desc, id`, [
        me.id,
      ]);
      const [last] = await q.query<{ cv_id: string; created_at: string }>(
        `select cv_id, created_at from calls where account_id = $1 and cv_id is not null and not sample
          order by created_at desc limit 1`,
        [me.id],
      );
      // A CV uploaded after the last call is the one they mean now.
      const newer = rows[0] && (!last || new Date(iso(rows[0].created_at)) > new Date(iso(last.created_at)));
      const next = newer ? rows[0]!.id : last?.cv_id;
      return rows.map((r) => ({ ...toCv(r), next: r.id === next }));
    });
  }

  /** The owner can review the saved text before using it on a call. */
  text(me: Account, id: string): Promise<{ text: string }> {
    return this.db.as(me.id, async (q) => {
      const [row] = await q.query<{ words: string }>("select words from cvs where id = $1 and account_id = $2", [
        id,
        me.id,
      ]);
      if (!row) throw notFound("That CV");
      return { text: row.words.slice(0, 20000) };
    });
  }

  /** The same CV twice is one entry. `learn` also sorts it into memory, for the person to check. */
  async save(me: Account, body: unknown): Promise<CvSaved> {
    const parsed = CvInput.safeParse(body);
    if (!parsed.success) {
      const message = parsed.error.issues.find((i) => i.path[0] === "data")?.message ?? "Choose a file";
      throw new ApiProblem(400, "CHECK_FILE", message, { file: message });
    }
    const { name, data, learn, replaces } = parsed.data;
    const words = await readFile(name, data);
    const cv = await this.db.as(me.id, async (q) => {
      if (!learn) await need(q, me, "callCvs");
      // Two uploads at the same moment cannot both take the last place.
      await q.query("select pg_advisory_xact_lock(hashtext($1))", [`cvs:${me.id}`]);
      const [n] = await q.query<{ others: number }>(
        "select count(*)::int as others from cvs where account_id = $1 and content_hash <> $2",
        [me.id, contentHash(words)],
      );
      const full = n!.others >= CV_MOST;
      const freed =
        full && replaces
          ? await q.query("delete from cvs where id = $1 and account_id = $2 returning id", [replaces, me.id])
          : [];
      if (full && !freed.length) {
        const message = `You have ${CV_MOST} CVs saved. Delete one you no longer need, then add this one.`;
        throw new ApiProblem(409, "FULL", message, { file: message });
      }
      const [row] = await q.query(
        `insert into cvs (account_id, name, words, content_hash) values ($1, $2, $3, $4)
         on conflict (account_id, content_hash) do update set name = excluded.name returning ${COLUMNS}`,
        [me.id, name, words, contentHash(words)],
      );
      return toCv(row!);
    });
    return { cv, learned: learn ? await this.memory.fromCv(me, name, words) : null };
  }

  async remove(me: Account, id: string): Promise<void> {
    const rows = await this.db.as(me.id, (q) =>
      q.query("delete from cvs where id = $1 and account_id = $2 returning id", [id, me.id]),
    );
    if (!rows.length) throw notFound("That CV");
  }
}

/** The chosen CV must still be there, and must be theirs. */
export async function checkCv(q: Q, me: Account, id: string | null): Promise<void> {
  if (!id) return;
  const [cv] = await q.query("select id from cvs where id = $1 and account_id = $2", [id, me.id]);
  const message = "That CV is no longer here. Choose another one.";
  if (!cv) throw new ApiProblem(400, "NO_CV", message, { cvId: message });
}
