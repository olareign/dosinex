import "server-only";
import { ExtensionAsk } from "@dosinex/recall/extension";
import type { NextRequest } from "next/server";
import { api, ApiError } from "./api";

export const CONNECT = "/connect-extension";

/** Where to go after signing in: only ever the approval page with a well-formed ask, never an address someone made up. */
export function backToConnect(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith(`${CONNECT}?`)) return null;
  const query = new URLSearchParams(value.slice(CONNECT.length));
  const ask = ExtensionAsk.safeParse(Object.fromEntries(query));
  if (!ask.success) return null;
  const browser = (query.get("browser") ?? "").slice(0, 40);
  return `${CONNECT}?${new URLSearchParams({ ...ask.data, browser })}`;
}

/*
 * The browser extension calls this web app, which passes the request on, because the API answers only our web server.
 * The extension sends its own token; cookies are never read here. Answering its origin by name is what lets it do
 * without permission to any site.
 */
function headersFor(request: NextRequest): Headers {
  const h = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  const origin = request.headers.get("origin") ?? "";
  if (/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Access-Control-Allow-Methods", "GET, POST, DELETE");
    h.set("Access-Control-Allow-Headers", "authorization, content-type");
    h.set("Access-Control-Max-Age", "600");
  }
  return h;
}
export const preflight = (request: NextRequest) => new Response(null, { status: 204, headers: headersFor(request) });

export async function forward(request: NextRequest, path: string, method: "GET" | "POST" | "DELETE") {
  const headers = headersFor(request);
  const token = /^Bearer (\S{20,200})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;
  let body: unknown;
  if (method === "POST") {
    const text = await request.text();
    try {
      // Two short codes are all that is ever sent here.
      body = text.length <= 1000 ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    body ??= {};
  }
  try {
    const data = await api<unknown>(path, { method, body, token });
    return data === undefined ? new Response(null, { status: 204, headers }) : Response.json(data, { headers });
  } catch (err) {
    if (err instanceof ApiError) return Response.json(err.problem, { status: err.status, headers });
    throw err;
  }
}
