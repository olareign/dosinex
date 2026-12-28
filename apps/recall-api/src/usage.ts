import { DEFAULT_RECALL_SETTINGS, type LimitKey } from "@dosinex/recall/admin";
import type { Account } from "./auth/auth.js";
import type { Q } from "./database/database.js";
import { ApiProblem } from "./problem.js";
import { readSettings } from "./settings.js";

/**
 * Listening and reading aloud: twice as many a day as answers, since people start again. False when they are used up,
 * so the device takes over instead of the person being stopped.
 */
export async function takeVoice(q: Q, me: Pick<Account, "id">, what: "listen" | "speak"): Promise<boolean> {
  const { limits } = (await readSettings(q)).settings;
  // A call listens to two sides, and each needs a new connection every ten minutes, and one more after every break.
  return count(q, me, what, limits.answer * 2 + (what === "listen" ? limits.call * 40 : 0));
}
/** Trying a question on the home page. Enough to see what it does, and a stop to anything that runs away. */
export async function takeTry(q: Q, me: Pick<Account, "id">): Promise<void> {
  if (!(await count(q, me, "try", 20))) throw usedUp();
}
/** Help within calls: far more than anyone needs in the calls they may have, and a stop to anything that runs away. */
export async function takeHelp(q: Q, me: Pick<Account, "id">): Promise<void> {
  const { limits } = (await readSettings(q)).settings;
  if (!(await count(q, me, "help", limits.call * 50))) throw usedUp();
}
const usedUp = () =>
  new ApiProblem(
    429,
    "DAILY_LIMIT",
    "You have reached today's limit. It opens again tomorrow, and everything you saved is still here.",
  );
async function count(q: Q, me: Pick<Account, "id">, what: string, most: number): Promise<boolean> {
  const rows = await q.query(
    `insert into usage_days (account_id, day, what, used) values ($1, (now() at time zone 'utc')::date, $2, 1)
     on conflict (account_id, day, what) do update set used = usage_days.used + 1 where usage_days.used < $3 returning used`,
    [me.id, what, most],
  );
  return rows.length > 0;
}

/** Takes one from today's allowance, or says it is used up. An admin sets how much one person can do in a day. */
export async function take(q: Q, me: Pick<Account, "id" | "isDemo">, what: LimitKey): Promise<void> {
  const { limits } = me.isDemo ? DEFAULT_RECALL_SETTINGS : (await readSettings(q)).settings;
  if (!(await count(q, me, what, limits[what]))) throw usedUp();
}
