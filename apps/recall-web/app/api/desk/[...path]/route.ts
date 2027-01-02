import { passOn } from "@/lib/api";

/*
 * The desktop card's way to Recall's API. Only the app calls it: it sends a header a web page cannot send without the
 * browser asking first, and this route never says yes to that, so no other site can act with the app's session. The
 * API itself checks whose call, CV or pass each request touches.
 */
type Method = "GET" | "POST" | "PATCH" | "DELETE";
const ID = "[0-9a-f-]{36}";
/** What the card may ask for, and where each one goes on the API. Anything else is refused. */
const ROUTES: { method: Method; path: RegExp; to: (m: RegExpMatchArray, q: URLSearchParams) => string }[] = [
  { method: "GET", path: /^me$/, to: () => "/v1/me" },
  {
    method: "GET",
    path: /^calls$/,
    to: (_, q) => `/v1/calls?page=${Math.max(1, Math.min(1000, Number.parseInt(q.get("page") ?? "1", 10) || 1))}`,
  },
  { method: "GET", path: new RegExp(`^calls/(${ID})$`), to: (m) => `/v1/calls/${m[1]}` },
  { method: "DELETE", path: new RegExp(`^calls/(${ID})$`), to: (m) => `/v1/calls/${m[1]}` },
  { method: "PATCH", path: new RegExp(`^calls/(${ID})/talk$`), to: (m) => `/v1/calls/${m[1]}/talk` },
];

function fromApp(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  return req.headers.get("x-recall-desktop") === "1" && (!site || site === "none" || site === "same-origin");
}

async function handle(req: Request, params: Promise<{ path: string[] }>, method: Method): Promise<Response> {
  if (!fromApp(req)) return new Response(null, { status: 403 });
  const path = (await params).path.join("/");
  const query = new URL(req.url).searchParams;
  for (const r of ROUTES) {
    const m = r.method === method ? path.match(r.path) : null;
    if (!m) continue;
    const body = method === "POST" || method === "PATCH" ? await req.json().catch(() => null) : undefined;
    return passOn(r.to(m, query), { method, body }, []);
  }
  return Response.json({ code: "NOT_FOUND", message: "The app asked for something Recall does not have." }, { status: 404 });
}

type Ctx = { params: Promise<{ path: string[] }> };
export const GET = (req: Request, { params }: Ctx) => handle(req, params, "GET");
export const POST = (req: Request, { params }: Ctx) => handle(req, params, "POST");
export const PATCH = (req: Request, { params }: Ctx) => handle(req, params, "PATCH");
export const DELETE = (req: Request, { params }: Ctx) => handle(req, params, "DELETE");
