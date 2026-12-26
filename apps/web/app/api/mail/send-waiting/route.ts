import { isSendWaiting } from "@dosinex/shared/outgoing";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { sendWaiting } from "@/lib/waiting-emails";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The API asks for this when it keeps an email for later, and from its queue every ten minutes. Nobody else can. */
export async function POST(request: Request): Promise<NextResponse> {
  const headers = { "Cache-Control": "no-store" };
  const { INTERNAL_API_SECRET } = env();
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!INTERNAL_API_SECRET || !isSendWaiting(token, INTERNAL_API_SECRET))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  // Stops with time to spare, so the email in hand is always finished.
  return NextResponse.json(await sendWaiting({ forMs: 20_000 }), { headers });
}
