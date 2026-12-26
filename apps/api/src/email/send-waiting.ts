import type { Db } from "@dosinex/shared";
import { SEND_WAITING_PATH, signSendWaiting } from "@dosinex/shared/outgoing";
import type { Env } from "../config/app-config.js";

/**
 * Asks the web app to send the waiting emails. It does the sending because Render's free servers may not open the
 * ports Gmail needs.
 */
export async function askToSend(
  env: Pick<Env, "INTERNAL_API_SECRET" | "PUBLIC_WEB_URL">,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const res = await fetchFn(new URL(SEND_WAITING_PATH, env.PUBLIC_WEB_URL), {
    method: "POST",
    headers: { Authorization: `Bearer ${signSendWaiting(env.INTERNAL_API_SECRET)}` },
    // A redirect would turn this into a page visit that sends nothing and looks fine.
    redirect: "error",
    signal: AbortSignal.timeout(65_000),
  });
  if (!res.ok) throw new Error(`The web app answered ${res.status}`);
}

/** The queue's job: only wakes the web app when an email is due. */
export async function sendWaitingIfDue(
  db: Db,
  env: Pick<Env, "INTERNAL_API_SECRET" | "PUBLIC_WEB_URL">,
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  const [due] = await db.query("select 1 from outgoing_emails where state = 'waiting' and next_at <= now() limit 1");
  if (!due) return false;
  await askToSend(env, fetchFn);
  return true;
}
