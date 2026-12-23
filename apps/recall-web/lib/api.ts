import "server-only";
import type { Problem } from "@dosinex/recall";
import { cookies, headers } from "next/headers";
import { env } from "./env";

/* The one way this app reaches Recall's API. Server to server: the browser never holds the session token. */

export const SESSION = "recall_session";
export const STATE = "recall_state";
/** Lets someone who was turned away ask for access, for a few minutes. */
export const ASK = "recall_ask";
/** The page to open after signing in, when it is not Home. */
export const BACK = "recall_back";
/** Which AI app was asking to connect, while its person signs in. Only the id of the request, never an address. */
export const CONNECT = "recall_connect";
export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: Problem,
  ) {
    super(problem.message);
    this.name = "ApiError";
  }
}
const AWAY: Problem = {
  code: "AWAY",
  message: "Recall did not answer. Check your connection and try again in a minute.",
};

/**
 * The address of the person's browser, for the API's limits. Our host writes the last entry of the chain; anything
 * before it was sent by the visitor and is not trusted.
 */
export const clientIp = (h: Headers): string =>
  h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";

type Init = { method?: "GET" | "POST" | "PATCH" | "DELETE"; body?: unknown; token?: string | null };
export async function api<T>(path: string, init: Init = {}): Promise<T> {
  const { RECALL_API_URL, RECALL_WEB_SECRET } = env();
  // The browser extension brings its own token; everyone else has the session cookie.
  const token = init.token === undefined ? (await cookies()).get(SESSION)?.value : init.token;
  let res: Response;
  try {
    res = await fetch(new URL(path, RECALL_API_URL), {
      method: init.method ?? "GET",
      headers: {
        "x-recall-web": RECALL_WEB_SECRET,
        "x-client-ip": clientIp(await headers()),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(init.body !== undefined && { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      // Writing questions and feedback takes a while; the free API host may also need a moment to wake up.
      signal: AbortSignal.timeout(90_000),
    });
  } catch (err) {
    // The person sees plain words; the log keeps the reason. Never the address's query or what was sent.
    const why = err instanceof Error ? ((err.cause as { code?: string } | undefined)?.code ?? err.name) : "unknown";
    console.error(`[api] no answer to ${init.method ?? "GET"} ${path.split("?")[0]}: ${why}`);
    throw new ApiError(502, AWAY);
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => null)) as unknown;
  if (res.ok) return body as T;
  const problem = body as Problem | null;
  throw new ApiError(res.status, problem?.message && problem.code ? problem : AWAY);
}
