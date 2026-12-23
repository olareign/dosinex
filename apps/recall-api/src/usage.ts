import type { Q } from "./database/database.js";
import { ApiProblem } from "./problem.js";

/** How much one person can do in a day. Generous for a person, small enough to cap what a runaway client costs. */
export const DAILY = { sort: 20, practice: 15, answer: 120, cue: 60 } as const;

/** Takes one from today's allowance, or says it is used up. */
export async function take(q: Q, accountId: string, what: keyof typeof DAILY): Promise<void> {
  const rows = await q.query(
    `insert into usage_days (account_id, day, what, used) values ($1, (now() at time zone 'utc')::date, $2, 1)
     on conflict (account_id, day, what) do update set used = usage_days.used + 1 where usage_days.used < $3 returning used`,
    [accountId, what, DAILY[what]],
  );
  if (!rows.length)
    throw new ApiProblem(
      429,
      "DAILY_LIMIT",
      "You have reached today's limit. It opens again tomorrow, and everything you saved is still here.",
    );
}
