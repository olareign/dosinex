import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { sendReminders } from "@/lib/hiring";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sameSecret = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * Reminds people who have not started an assessment that is about to close. Called by the scheduler with
 * `Authorization: Bearer $CRON_SECRET`; anyone else gets a 401. Safe to call as often as you like: each person is claimed
 * in the database before the email goes, so nobody is reminded twice.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { CRON_SECRET, DATABASE_URL } = env();
  if (!CRON_SECRET || !DATABASE_URL)
    return NextResponse.json({ error: "Not configured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${CRON_SECRET}`))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ok: true, sent: await sendReminders() }, { headers: { "Cache-Control": "no-store" } });
}
