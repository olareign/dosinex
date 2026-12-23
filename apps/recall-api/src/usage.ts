import { DEFAULT_RECALL_SETTINGS, type LimitKey } from "@dosinex/recall/admin";
import type { Account } from "./auth/auth.js";
import type { Q } from "./database/database.js";
import { ApiProblem } from "./problem.js";
import { readSettings } from "./settings.js";

/** Takes one from today's allowance, or says it is used up. An admin sets how much one person can do in a day. */
export async function take(q: Q, me: Pick<Account, "id" | "isDemo">, what: LimitKey): Promise<void> {
  const { limits } = me.isDemo ? DEFAULT_RECALL_SETTINGS : (await readSettings(q)).settings;
  const rows = await q.query(
    `insert into usage_days (account_id, day, what, used) values ($1, (now() at time zone 'utc')::date, $2, 1)
     on conflict (account_id, day, what) do update set used = usage_days.used + 1 where usage_days.used < $3 returning used`,
    [me.id, what, limits[what]],
  );
  if (!rows.length)
    throw new ApiProblem(
      429,
      "DAILY_LIMIT",
      "You have reached today's limit. It opens again tomorrow, and everything you saved is still here.",
    );
}
