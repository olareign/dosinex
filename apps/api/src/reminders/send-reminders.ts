import { claimReminders, isDemoSlug, reminderEmail, type Db } from "@dosinex/shared";
import type { Mailer } from "../email/mailer.js";

/**
 * Sends every reminder that is due. Each person is claimed in the database before their email goes, so a retry, a
 * restart or the web app's daily fallback never sends twice. One failed email is logged and never stops the rest.
 */
export async function sendDueReminders(db: Db, mailer: Mailer, webUrl: string, now = new Date()): Promise<number> {
  const due = await claimReminders(db, now);
  const link = new URL("/dashboard/assessments", webUrl).toString();
  let sent = 0;
  for (const d of due) {
    if (isDemoSlug(d.slug)) continue;
    const [owner] = await db.query<{ email: string }>("select email from users where slug = $1", [d.slug]);
    if (!owner) continue;
    try {
      if ((await mailer.send({ to: owner.email, ...reminderEmail(d, link) })) === "sent") sent += 1;
    } catch (err) {
      console.error("[reminders] email failed:", err instanceof Error ? err.message : err);
    }
  }
  return sent;
}
