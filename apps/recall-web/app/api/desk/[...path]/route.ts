import { z } from "zod";
import { passOn } from "@/lib/api";

/*
 * The desktop card's way to Recall's API. Only the app calls it: it sends a header a web page cannot send without the
 * browser asking first, and this route never says yes to that, so no other site can act with the app's session. The
 * API itself checks whose call, CV or pass each request touches.
 */
type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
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
  { method: "GET", path: /^cvs$/, to: () => "/v1/cvs" },
  { method: "DELETE", path: new RegExp(`^cvs/(${ID})$`), to: (m) => `/v1/cvs/${m[1]}` },
  { method: "GET", path: /^cvs\/details$/, to: () => "/v1/cvs/details" },
  { method: "PUT", path: /^cvs\/details$/, to: () => "/v1/cvs/details" },
  { method: "POST", path: new RegExp(`^cvs/(${ID})/topics$`), to: (m) => `/v1/cvs/${m[1]}/topics` },
  { method: "GET", path: new RegExp(`^cvs/(${ID})/brief$`), to: (m) => `/v1/cvs/${m[1]}/brief` },
];
/** A CV from the card: only its name, the file and the one it replaces. It is never sorted into memory from here. */
const CvUpload = z.object({ name: z.string().min(1).max(200), data: z.string().min(1), replaces: z.uuid().optional() });
async function upload(req: Request): Promise<Response> {
  const read = CvUpload.safeParse(await req.json().catch(() => null));
  if (!read.success) return Response.json({ code: "CHECK_FILE", message: "Choose a PDF or Word file." }, { status: 400 });
  return passOn("/v1/cvs", { method: "POST", body: { ...read.data, learn: false } }, []);
}

/**
 * Starting a call from the card. The card's Start stands for the box on the website: the card says, beside Start, that
 * pressing it confirms notes and AI help are allowed. The rest is built here, so the app can never send more than this.
 */
const Start = z.object({
  key: z.string().min(8).max(80),
  title: z.string().trim().max(160).default(""),
  company: z.string().trim().max(160).default(""),
  about: z.string().trim().max(20_000).default(""),
  cvId: z.uuid().nullable().default(null),
});
async function start(req: Request): Promise<Response> {
  const read = Start.safeParse(await req.json().catch(() => null));
  if (!read.success) return Response.json({ code: "BAD_REQUEST", message: "The app sent a call Recall can't read." }, { status: 400 });
  // The card asks for both before it gets here. This is the same rule, where it cannot be skipped.
  if (!read.data.cvId) return Response.json({ code: "NEED_CV", message: "Add your CV first, so answers come from your own work." }, { status: 400 });
  if (!read.data.title) return Response.json({ code: "NEED_ROLE", message: "Add the role you are interviewing for first." }, { status: 400 });
  return passOn("/v1/calls", { method: "POST", body: { ...read.data, kind: "interview", allowed: true, sample: false } }, []);
}

function fromApp(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  return req.headers.get("x-recall-desktop") === "1" && (!site || site === "none" || site === "same-origin");
}

async function handle(req: Request, params: Promise<{ path: string[] }>, method: Method): Promise<Response> {
  if (!fromApp(req)) return new Response(null, { status: 403 });
  const path = (await params).path.join("/");
  const query = new URL(req.url).searchParams;
  if (method === "POST" && path === "calls") return start(req);
  if (method === "POST" && path === "cvs") return upload(req);
  for (const r of ROUTES) {
    const m = r.method === method ? path.match(r.path) : null;
    if (!m) continue;
    const body = method === "POST" || method === "PATCH" || method === "PUT" ? await req.json().catch(() => null) : undefined;
    return passOn(r.to(m, query), { method, body }, []);
  }
  return Response.json({ code: "NOT_FOUND", message: "The app asked for something Recall does not have." }, { status: 404 });
}

type Ctx = { params: Promise<{ path: string[] }> };
export const GET = (req: Request, { params }: Ctx) => handle(req, params, "GET");
export const POST = (req: Request, { params }: Ctx) => handle(req, params, "POST");
export const PATCH = (req: Request, { params }: Ctx) => handle(req, params, "PATCH");
export const PUT = (req: Request, { params }: Ctx) => handle(req, params, "PUT");
export const DELETE = (req: Request, { params }: Ctx) => handle(req, params, "DELETE");
