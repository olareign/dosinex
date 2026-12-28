import { Inject, Injectable } from "@nestjs/common";
import { type ListenPass, NOT_OURS, SAMPLE_CALL } from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { Database } from "../database/database.js";
import { notFound } from "../problem.js";
import { Providers } from "../providers.js";
import { z } from "zod";
import { takeVoice } from "../usage.js";

/** The longest one answer can be listened to. An open microphone nobody is using stops costing money here. */
export const LISTEN_SECONDS = 600;

/** Only the service's own word for it and a number, so nothing else can end up in the log. */
const Again = z.object({ after: z.string().regex(/^[a-z0-9_]{1,40} after \d{1,6}s$/) });

/**
 * Every way this can go wrong ends in "use the device instead" (null), never in an error: a practice carries on without
 * the natural voice.
 */
@Injectable()
export class VoiceService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
  ) {}

  async listen(me: Account, body: unknown): Promise<ListenPass> {
    const { after } = Again.safeParse(body).data ?? {};
    // Why a connection ended is otherwise only known to the person's own browser.
    if (after) console.info(`[voice] listening again: ${after}`);
    const why = after?.split(" ")[0] ?? "";
    if (NOT_OURS.includes(why)) {
      await this.db.as(me.id, (q) =>
        q.query(
          `insert into listening_trouble (account_id, why) values ($1, $2)
           on conflict (account_id) do update set why = excluded.why, last_at = now(),
             times = listening_trouble.times + 1`,
          [me.id, why],
        ),
      );
      return null;
    }
    const voice = await this.providers.voice(me);
    if (!voice) return null;
    // It was turned away a moment ago, so this device starts at once instead of failing first.
    const [turned] = await this.db.as(me.id, (q) =>
      q.query("select 1 from listening_trouble where account_id = $1 and last_at > now() - interval '5 minutes'", [
        me.id,
      ]),
    );
    if (turned) return null;
    if (!(await this.db.as(me.id, (q) => takeVoice(q, me, "listen")))) {
      console.warn("[voice] today's share of listening is used up");
      return null;
    }
    try {
      return { address: await voice.listen(LISTEN_SECONDS) };
    } catch (err) {
      return this.without(err);
    }
  }
  async speak(me: Account, questionId: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array> | null> {
    const text = await this.db.as(me.id, async (q) => {
      const [r] = await q.query<{ text: string }>("select text from questions where id = $1 and account_id = $2", [
        questionId,
        me.id,
      ]);
      return r?.text;
    });
    if (text === undefined) throw notFound("That question");
    return this.say(me, text, signal);
  }
  /** One line of the made-up interviewer. Only our own words, so nobody can have anything else read out. */
  async sample(me: Account, line: number, signal: AbortSignal): Promise<ReadableStream<Uint8Array> | null> {
    const said = SAMPLE_CALL[line];
    if (said?.who !== "them") throw notFound("That line");
    return this.say(me, said.text, signal);
  }
  private async say(me: Account, text: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array> | null> {
    const voice = await this.providers.voice(me);
    if (!voice || !(await this.db.as(me.id, (q) => takeVoice(q, me, "speak")))) return null;
    try {
      return await voice.speak(text, AbortSignal.any([signal, AbortSignal.timeout(20_000)]));
    } catch (err) {
      return this.without(err);
    }
  }
  private without(err: unknown): null {
    console.error("[voice] using the device instead:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
    return null;
  }
}
