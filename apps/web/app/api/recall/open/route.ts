import { signRecallHandoff } from "@dosinex/shared/recall-token";
import { NextResponse } from "next/server";
import { getUserRecord } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";
import { AFTER_LOGIN, isRecallState, recallOpenPath } from "@/lib/recall";

/** Hands a signed-in person over to Dosinex Recall. Off (404) until RECALL_URL and RECALL_SHARED_SECRET are set. */
export async function GET(request: Request): Promise<NextResponse> {
  const { RECALL_URL, RECALL_SHARED_SECRET } = env();
  const state = new URL(request.url).searchParams.get("state");
  if (!RECALL_URL || !RECALL_SHARED_SECRET) return new NextResponse("Not found", { status: 404 });
  // The state is made by Recall's own sign-in button; without one, start there.
  if (!isRecallState(state)) return NextResponse.redirect(new URL("/", RECALL_URL));

  const email = (await auth())?.user?.email?.toLowerCase();
  if (!email) {
    const res = NextResponse.redirect(new URL("/login", request.url));
    res.cookies.set(AFTER_LOGIN, recallOpenPath(state), {
      httpOnly: true,
      sameSite: "lax",
      secure: env().NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
    return res;
  }
  const name = (await getUserRecord(email))?.name ?? "";
  const to = new URL("/auth/callback", RECALL_URL);
  to.searchParams.set("token", signRecallHandoff({ email, name, state, secret: RECALL_SHARED_SECRET }));
  const res = NextResponse.redirect(to);
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");
  res.cookies.delete(AFTER_LOGIN);
  return res;
}
