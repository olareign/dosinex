import { type NextRequest, NextResponse } from "next/server";
import { inDesktopApp } from "./lib/in-app";

/** The same name as in lib/api.ts, which cannot be used here because it only runs with a page. */
const SESSION = "recall_session";

/**
 * The front page is the same for every visitor, so our host keeps a copy near them and shows it at once. Sending someone
 * who is signed in to their own Home therefore happens here, before that copy is looked at.
 */
export function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const here = req.cookies.has(SESSION);
  if (pathname === "/" && here) return NextResponse.redirect(new URL("/home", req.url));
  if (!here && (pathname === "/" || pathname === "/home") && inDesktopApp(req.headers))
    return NextResponse.redirect(new URL("/sign-in", req.url));
  const res = NextResponse.next();
  // A session that ended is forgotten, or the front page would keep sending its person away.
  if (pathname === "/sign-in" && here && searchParams.has("ended")) res.cookies.delete(SESSION);
  return res;
}
export const config = { matcher: ["/", "/home", "/sign-in"] };
