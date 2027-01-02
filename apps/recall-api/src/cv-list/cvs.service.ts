import { Inject, Injectable } from "@nestjs/common";
import { CV_MOST, CvInput, type CvBrief, type CvSaved, CardDetails, guessFields, isRole, JobText, jobTopics, joinTopics, nameOn, whyFields, withCalls, type SavedCv } from "@dosinex/recall";
import { checkSorted } from "../brain/guard.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { Providers } from "../providers.js";
import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";
import type { Account } from "../auth/auth.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { readFile } from "../memory/files.js";
import { contentHash } from "../memory/items.js";
import { MemoryService } from "../memory/memory.service.js";
import { ApiProblem, notFound } from "../problem.js";
import { need, readSettings } from "../settings.js";

const COLUMNS = "id, name, created_at";
const toCv = (r: Row): SavedCv => ({ id: r.id as string, name: r.name as string, createdAt: iso(r.created_at) });

/** The CVs a person uploaded, so each call can use the one that was sent for that job. */
@Injectable()
export class CvsService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(MemoryService) private readonly memory: MemoryService,
    @Inject(Providers) private readonly providers: Providers,
  ) {}

  /**
   * The summary, topics, fields and roles of one of their CVs, for the card's call details. Worked out from the CV
   * alone, with the same sorting as memory (so the admin's AI switch and monthly cap apply), then kept with the CV.
   * Nothing in it is invented: every item was checked against the CV's words.
   */
  async brief(me: Account, id: string): Promise<CvBrief> {
    const [cv] = await this.db.as(me.id, (q) =>
      q.query<{ words: string; brief: CvBrief | null }>("select words, brief from cvs where id = $1 and account_id = $2", [id, me.id]),
    );
    if (!cv) throw notFound("That CV");
    const now = (brief: CvBrief) =>
      this.db.as(me.id, async (q) => {
        const { settings } = await readSettings(q);
        const calls = await q.query<{ title: string }>(
          "select title from calls where account_id = $1 and not sample order by created_at desc limit 20",
          [me.id],
        );
        const list = me.isDemo ? DEFAULT_RECALL_SETTINGS.fields : settings.fields;
        return withCalls(brief, calls.map((c) => c.title), list);
      });
    if (cv.brief) return now(cv.brief);
    const brain = await this.providers.brain(me);
    const sorted = await brain.sort(cv.words, "cv").catch(() => new RulesBrain().sort(cv.words, "cv"));
    const checked = checkSorted(sorted, cv.words).filter((i) => !i.invented.length);
    // With the AI off or out of money, the built-in rules only read a CV with headings, so plain lines are read here.
    const items = checked.length ? checked : plainItems(cv.words);
    const roles = [...new Set(items.filter((i) => i.kind === "role").map((i) => i.title))].slice(0, 6);
    if (!items.length) {
      const message = "This CV could not be read. It may be a scanned picture.";
      throw new ApiProblem(422, "CV_UNREADABLE", message);
    }
    const topics = [
      ...new Set(items.filter((i) => i.kind === "project" || i.kind === "skill" || i.kind === "story").map((i) => i.title)),
    ].slice(0, 12);
    const jobLine = items
      .filter((i) => i.kind === "role")
      .slice(0, 3)
      .map((i) => [i.title, i.organisation && `at ${i.organisation}`, i.period && `(${i.period})`].filter(Boolean).join(" "));
    const summary = [
      jobLine.length ? `${jobLine.join("; ")}.` : "",
      topics.length ? `Worked on ${topics.slice(0, 6).join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 2000);
    const made = await this.db.as(me.id, async (q) => {
      const { settings } = await readSettings(q);
      const fields = guessFields(
        roles,
        items.map((i) => `${i.title} ${i.body}`),
        [],
        me.isDemo ? DEFAULT_RECALL_SETTINGS.fields : settings.fields,
      );
      const jobs = items.filter((i) => i.kind === "role");
      const why = whyFields(fields, [
        ...jobs.map((i) => ({
          text: i.title,
          label: [`${i.title}${i.organisation ? ` at ${i.organisation}` : ""}`, i.period].filter(Boolean).join(", "),
        })),
        ...items.map((i) => ({ text: `${i.title} ${i.body}`, label: i.title })),
      ]);
      const brief: CvBrief = { name: nameOn(cv.words), summary, topics, fields, roles, why };
      await q.query("update cvs set brief = $1 where id = $2 and account_id = $3", [JSON.stringify(brief), id, me.id]);
      return brief;
    });
    return now(made);
  }

  /** What they may be asked about: the CV and the job together. The CV's own topics alone when there is no job yet. */
  async topics(me: Account, id: string, body: unknown): Promise<{ topics: string[] }> {
    const parsed = JobText.safeParse(body);
    if (!parsed.success) throw new ApiProblem(400, "CHECK_JOB", "That job description is too long. Keep it under 8,000 characters.");
    const { job } = parsed.data;
    const { topics } = await this.brief(me, id);
    if (!job) return { topics };
    const brain = await this.providers.brain(me);
    const source = job.toLowerCase();
    const found = (await brain.sort(job, "job").catch(() => []))
      .map((i) => i.title.trim())
      // Only what the job says itself: every topic shares a real word with it.
      .filter((t) => t.length <= 60 && t.toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).some((w) => w.length > 2 && source.includes(w)));
    return { topics: joinTopics(topics, found.length ? found : jobTopics(job)) };
  }

  /** What they filled in last time. The first time: the role of their last call, if it had one. */
  lastDetails(me: Account): Promise<CardDetails> {
    return this.db.as(me.id, async (q) => {
      const [row] = await q.query<{ details: unknown }>("select details from call_details where account_id = $1", [me.id]);
      const kept = CardDetails.safeParse(row?.details ?? {});
      const details = kept.success ? kept.data : CardDetails.parse({});
      if (!row) {
        const calls = await q.query<{ title: string }>(
          "select title from calls where account_id = $1 and not sample order by created_at desc limit 20",
          [me.id],
        );
        details.role = calls.map((c) => c.title).find(isRole) ?? "";
      }
      if (details.cvId) {
        const [cv] = await q.query("select id from cvs where id = $1 and account_id = $2", [details.cvId, me.id]);
        // The words and topics came from a CV that is gone.
        if (!cv) return { ...details, cvId: null, summary: "", topics: [] };
      }
      return details;
    });
  }
  async keepDetails(me: Account, body: unknown): Promise<void> {
    const parsed = CardDetails.safeParse(body);
    if (!parsed.success) throw new ApiProblem(400, "CHECK_DETAILS", "Those details could not be kept. Shorten them and try again.");
    await this.db.as(me.id, async (q) => {
      await checkCv(q, me, parsed.data.cvId);
      await q.query(
        `insert into call_details (account_id, details) values ($1, $2)
          on conflict (account_id) do update set details = excluded.details, updated_at = now()`,
        [me.id, JSON.stringify(parsed.data)],
      );
    });
  }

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

const JOB = /\b(engineer|developer|manager|designer|analyst|lead|scientist|architect|consultant|administrator|tutor|intern)\b/i;
/** Job lines and a skills line, read straight from the CV's words, for when nothing sorted it. */
export function plainItems(words: string): { kind: string; title: string; organisation: string; period: string; body: string }[] {
  const lines = words.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && l.length <= 160);
  const out: { kind: string; title: string; organisation: string; period: string; body: string }[] = [];
  for (const line of lines) {
    const skills = line.match(/^(skills|tools|technologies|stack)\s*[:-]\s*(.+)$/i);
    if (skills) {
      for (const s of skills[2]!.split(/[,;|]/).map((x) => x.trim()).filter((x) => x.length > 1 && x.length <= 60))
        out.push({ kind: "skill", title: s, organisation: "", period: "", body: "" });
      continue;
    }
    if (!JOB.test(line) || line.split(" ").length > 14) continue;
    const [title, organisation = "", ...rest] = line.split(/\s*[,|–—]\s*| at /).map((x) => x.trim());
    out.push({ kind: "role", title: title!, organisation, period: rest.join(" "), body: "" });
  }
  return out.slice(0, 20);
}

/** The chosen CV must still be there, and must be theirs. */
export async function checkCv(q: Q, me: Account, id: string | null): Promise<void> {
  if (!id) return;
  const [cv] = await q.query("select id from cvs where id = $1 and account_id = $2", [id, me.id]);
  const message = "That CV is no longer here. Choose another one.";
  if (!cv) throw new ApiProblem(400, "NO_CV", message, { cvId: message });
}
