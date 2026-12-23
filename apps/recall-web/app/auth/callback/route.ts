import { ConnectAskId, type SessionStart } from "@dosinex/recall";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import { api, ApiError, ASK, BACK, CONNECT, cookieOptions, SESSION, STATE } from "@/lib/api";
import { backToConnect } from "@/lib/extension";

/** Dosinex sends the person back here with a one-use pass, which the API swaps for a session. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const jar = await cookies();
  const state = jar.get(STATE)?.value;
  const connect = ConnectAskId.safeParse(jar.get(CONNECT)?.value).data;
  // Relative, so it works behind any host name.
  const go = (to: string) => {
    const res = new NextResponse(null, {
      status: 303,
      headers: { Location: to, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
    res.cookies.delete(STATE);
    res.cookies.delete(BACK);
    res.cookies.delete(CONNECT);
    return res;
  };
  try {
    const s = await api<SessionStart>("/v1/auth/handoff", {
      method: "POST",
      body: { token: request.nextUrl.searchParams.get("token"), state },
    });
    const res = go(connect ? `/connect?ask=${connect}` : (backToConnect(jar.get(BACK)?.value) ?? "/home"));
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
