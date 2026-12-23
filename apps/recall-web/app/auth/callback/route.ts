import type { SessionStart } from "@dosinex/recall";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { api, ApiError, cookieOptions, SESSION, STATE } from "@/lib/api";

/** Dosinex sends the person back here with a one-use pass, which the API swaps for a session. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const state = (await cookies()).get(STATE)?.value;
  // Relative, so it works behind any host name.
  const go = (to: string) => {
    const res = new NextResponse(null, {
      status: 303,
      headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
    res.cookies.delete(STATE);
    return res;
  };
  try {
    const s = await api<SessionStart>("/v1/auth/handoff", {
      method: "POST",
      body: { token: request.nextUrl.searchParams.get("token"), state },
    });
    const res = go("/home");
    res.cookies.set(
      SESSION,
      s.token,
      cookieOptions(Math.max(60, Math.floor((Date.parse(s.expiresAt) - Date.now()) / 1000))),
    );
    return res;
  } catch (err) {
    if (err instanceof ApiError)
      return go(err.problem.code === "NOT_OPEN" ? "/?closed=1" : err.status === 401 ? "/?again=1" : "/?away=1");
    throw err;
  }
}
