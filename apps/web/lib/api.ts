import "server-only";
import { signServiceToken } from "@dosinex/shared/service-token";
import { env } from "./env";

/*
 * The one way this app reaches the Dosinex API (apps/api), which owns the database and the server rules. Server to
 * server only: each request carries a 60-second token signed with INTERNAL_API_SECRET naming the signed-in person.
 * The browser never calls the API and never sees the token.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Init = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number>;
  /** Names one action of the person, so sending it twice does it once. Every write gets one; pass your own to retry. */
  idempotencyKey?: string;
};

/**
 * Calls the API as `email`. Returns the parsed JSON (undefined for 204). Throws ApiError with the status for any
 * answer other than 2xx, and for a timeout (status 504) or no answer at all (502), so callers can tell
 * "not found" from "the API is down".
 */
export async function api<T>(email: string, path: string, init: Init = {}, fetchFn: typeof fetch = fetch): Promise<T> {
  const { API_URL, INTERNAL_API_SECRET } = env();
  if (!API_URL || !INTERNAL_API_SECRET)
    throw new ApiError("The API is not configured (API_URL, INTERNAL_API_SECRET).", 503);
  const url = new URL(path.replace(/^\//, ""), API_URL.endsWith("/") ? API_URL : `${API_URL}/`);
  for (const [k, v] of Object.entries(init.query ?? {})) url.searchParams.set(k, String(v));
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${signServiceToken(email, INTERNAL_API_SECRET)}`,
        ...(init.method && init.method !== "GET"
          ? { "Idempotency-Key": init.idempotencyKey ?? crypto.randomUUID() }
          : {}),
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      // A sleeping free-plan API can take a while to wake; give up before the page itself times out.
      signal: AbortSignal.timeout(25_000),
    });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    throw new ApiError(
      timedOut ? "The API took too long to answer." : "The API could not be reached.",
      timedOut ? 504 : 502,
    );
  }
  if (!res.ok)
    throw new ApiError(`The API answered ${res.status} for ${init.method ?? "GET"} ${url.pathname}`, res.status);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
