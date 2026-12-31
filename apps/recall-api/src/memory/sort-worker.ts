import { Inject, Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { checkSorted } from "../brain/guard.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { ENV, type Env } from "../config/config.js";
import { Database } from "../database/database.js";
import { everyHour, OneTimer } from "../hourly.js";
import { Providers } from "../providers.js";
import { addItems } from "./items.js";

const TRIES = 3;
/** How soon to look again when an import was due but could not be taken just now. */
const AGAIN_SOON_MS = 15_000;
type Job = {
  id: string;
  account_id: string;
  kind: "paste" | "file" | "cv" | "app";
  label: string;
  raw_text: string;
  attempts: number;
  is_demo: boolean;
};

/**
 * Sorts what people send, one import at a time, with the imports table as its queue: a job is claimed for a few
 * minutes, so a restart picks it up again and a second server never sorts it twice.
 *
 * Nothing polls. Sorting starts when something is added; when a try fails or a claim is still held, one timer is set
 * for the moment it is due; and an hourly round, on the same clock as the other backups, catches anything missed. So
 * the database can sleep when nobody is using Recall.
 */
@Injectable()
export class SortWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private chain: Promise<void> = Promise.resolve();
  private round: { stop(): void } | undefined;
  private readonly retry = new OneTimer(() => this.kick());
  private timed = false;
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === "test") return;
    this.start();
  }
  async onApplicationShutdown() {
    this.stop();
    await this.chain;
  }

  /** On start: pick up whatever was waiting, set the timer for anything still held, and join the hourly round. */
  start() {
    this.timed = true;
    this.round ??= everyHour(() => this.kick());
    this.kick();
  }
  stop() {
    this.timed = false;
    this.round?.stop();
    this.round = undefined;
    this.retry.clear();
  }
  /** Milliseconds until the retry timer fires, or null. For tests. */
  retryIn(): number | null {
    return this.retry.left();
  }

  /** Starts sorting without making the person wait for it. */
  kick() {
    void this.drain().catch((err) => console.error("[sort] stopped:", err instanceof Error ? err.message : "unknown"));
  }
  /** Sorts everything that is due, then sets one timer for whatever is due later. */
  drain(): Promise<void> {
    const run = this.chain.then(async () => {
      while (await this.next());
      if (this.timed) await this.planRetry();
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Asked in the same minute as the work it follows, so it never wakes the database by itself. */
  private async planRetry() {
    const [due] = await this.db.system((q) =>
      q.query<{ ms: number | null }>(
        `select (extract(epoch from (min(run_after) - now())) * 1000)::float8 as ms
           from imports where status in ('queued', 'sorting')`,
      ),
    );
    // Due straight after a drain means another server holds it for now: look again soon, as the old round did.
    if (due?.ms != null && this.timed) this.retry.set(due.ms > 0 ? due.ms + 250 : AGAIN_SOON_MS);
  }

  private async next(): Promise<boolean> {
    const [job] = await this.db.system((q) =>
      q.query<Job>(
        `update imports i set status = 'sorting', attempts = i.attempts + 1, run_after = now() + interval '5 minutes'
         from accounts a where a.id = i.account_id and i.id = (
           select id from imports where status in ('queued', 'sorting') and run_after <= now() order by run_after limit 1 for update skip locked)
         returning i.id, i.account_id, i.kind, i.label, i.raw_text, i.attempts, a.is_demo`,
      ),
    );
    if (!job) return false;
    const as = job.kind === "cv" ? "cv" : "history";
    try {
      const brain = await this.providers.brain({ id: job.account_id, isDemo: job.is_demo });
      const sorted = await brain.sort(job.raw_text, as).catch((err) => {
        // Our own prompt has headings the built-in rules can read, so an AI outage does not lose the paste.
        if (brain.writer === "ai" && job.attempts >= TRIES) return new RulesBrain().sort(job.raw_text, as);
        throw err;
      });
      await this.store(job, checkSorted(sorted, job.raw_text));
    } catch (err) {
      console.error("[sort] try failed:", err instanceof Error ? err.name : "unknown");
      await this.finish(
        job,
        job.attempts >= TRIES ? "failed" : "queued",
        "Sorting did not finish. Your text is safe. Press Try again.",
      );
    }
    return true;
  }

  private async store(job: Job, items: ReturnType<typeof checkSorted>) {
    if (!items.length)
      return this.finish(
        job,
        "failed",
        job.kind === "cv"
          ? "We could not find jobs or skills in that CV. Try a Word file, or paste the text."
          : job.kind === "app"
            ? "We could not find any work history in that. Ask your AI app to read the career guide and send it again."
            : "We could not find any work history in that. Copy the prompt, ask your AI app again, and paste its whole answer.",
      );
    await this.db.as(job.account_id, async (q) => {
      // Gone, or claimed again by someone else: keep nothing.
      const mine = await q.query(
        "select 1 from imports where id = $1 and account_id = $2 and status = 'sorting' and attempts = $3 for update",
        [job.id, job.account_id, job.attempts],
      );
      if (!mine.length) return;
      await addItems(q, job.account_id, items, { origin: job.kind, label: job.label, importId: job.id });
      await q.query(
        "update imports set status = 'ready', raw_text = null, problem = null, item_count = $3 where id = $1 and account_id = $2",
        [job.id, job.account_id, items.length],
      );
    });
  }

  private async finish(job: Job, status: "failed" | "queued", problem: string) {
    await this.db.as(job.account_id, (q) =>
      q.query(
        `update imports set status = $4, problem = $5, run_after = now() + make_interval(secs => 20 * attempts)
         where id = $1 and account_id = $2 and attempts = $3 and status = 'sorting'`,
        [job.id, job.account_id, job.attempts, status, status === "failed" ? problem : null],
      ),
    );
  }
}
