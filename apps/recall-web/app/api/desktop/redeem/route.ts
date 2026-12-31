import { RedeemDesktop } from "@dosinex/recall/desktop";
import type { SessionStart } from "@dosinex/recall";
import { cookies } from "next/headers";
import { api, ApiError, cookieOptions, SESSION } from "@/lib/api";

/**
 * The desktop app trades its one-use code and its secret for a session, which lands in the app's own cookie jar. Only
 * the app calls this: a web page cannot send the header without the browser asking first, and this route never says
 * yes to that, so no other site can sign a visitor in to an account of its choosing.
 */
export async function POST(req: Request): Promise<Response> {
  const site = req.headers.get("sec-fetch-site");
  if (req.headers.get("x-recall-desktop") !== "1" || (site && site !== "none" && site !== "same-origin"))
    return new Response(null, { status: 403 });
  const body = RedeemDesktop.safeParse(await req.json().catch(() => null));
  if (!body.success || !body.data.code)
    return Response.json(
      { code: "OLD_CODE", message: "That code is 8 letters and numbers, like K7QM-4XPA. Check it and try again." },
      { status: 400 },
    );
  try {
    const s = await api<SessionStart>("/v1/auth/desktop/redeem", { method: "POST", body: body.data, token: null });
    const seconds = Math.floor((Date.parse(s.expiresAt) - Date.now()) / 1000);
    (await cookies()).set(SESSION, s.token, cookieOptions(Math.max(60, seconds)));
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof ApiError) return Response.json(err.problem, { status: err.status });
    throw err;
  }
}
