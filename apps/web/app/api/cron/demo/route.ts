import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { demoEnabled, resetDemo } from "@/lib/demo";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const sameSecret = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

const noStore = { "Cache-Control": "no-store" };

/**
 * The daily demo reset (see vercel.json): puts every demo page, shortlist and enquiry back to how it started. Only
 * demo rows are touched, and only while DEMO_ENABLED=true. Called with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const { CRON_SECRET } = env();
  if (!CRON_SECRET) return NextResponse.json({ error: "Not configured" }, { status: 503, headers: noStore });
  if (!sameSecret(request.headers.get("authorization") ?? "", `Bearer ${CRON_SECRET}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  }
  if (!demoEnabled()) return NextResponse.json({ ok: true, reset: false, reason: "demo off" }, { headers: noStore });
  return NextResponse.json({ ok: true, reset: await resetDemo() }, { headers: noStore });
}
