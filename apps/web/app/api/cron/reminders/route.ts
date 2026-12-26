import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { sendReminders } from "@/lib/hiring";
import { sendWaiting } from "@/lib/waiting-emails";
import { sendPaidNotices, sendPlanReminders } from "@/lib/billing-notices";
import { sendRecallEmails, tellAboutPasses } from "@/lib/recall-paid";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sameSecret = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * The daily emails: any still waiting for room, assessments about to close, plans and Recall passes about to end, and payments an Owner was not told
 * about at the time. One kind failing does not stop the others, and the answer says so. Called by the scheduler with
 * `Authorization: Bearer $CRON_SECRET`; anyone else gets a 401. Safe to call as often as you like: each person is claimed
 * in the database before the email goes, so nobody is reminded twice.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { CRON_SECRET, DATABASE_URL } = env();
  if (!CRON_SECRET || !DATABASE_URL)
    return NextResponse.json({ error: "Not configured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${CRON_SECRET}`))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const jobs = {
    // First: these are oldest, and the day's limit has just started again.
    waiting: async () => (await sendWaiting({ forMs: 15_000 })).sent,
    sent: sendReminders,
    plans: sendPlanReminders,
    paid: sendPaidNotices,
    passes: tellAboutPasses,
    recall: sendRecallEmails,
  };
  const done: Record<string, number> = {};
  let ok = true;
  for (const [name, job] of Object.entries(jobs)) {
    try {
      done[name] = await job();
    } catch (err) {
      ok = false;
      console.error(`[cron] ${name} failed:`, err instanceof Error ? err.message : err);
    }
  }
  return NextResponse.json({ ok, ...done }, { status: ok ? 200 : 500, headers: { "Cache-Control": "no-store" } });
}
