import type { SessionStart } from "@dosinex/recall";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { api, ApiError, ASK, cookieOptions, SESSION, STATE } from "@/lib/api";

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
    if (err instanceof ApiError) {
      const { code, ask } = err.problem;
      if (code === "ASKED") return go("/sign-in?asked=1");
      if (code !== "NOT_OPEN") return go(err.status === 401 ? "/sign-in?again=1" : "/sign-in?away=1");
      if (!ask) return go("/sign-in?shut=1");
      const res = go("/sign-in?closed=1");
      res.cookies.set(ASK, ask, cookieOptions(900));
      return res;
    }
    throw err;
  }
}
