import { fromHere, passOn } from "@/lib/api";

/** One pass for the online listener. The browser then talks to it directly, so words come back without a detour. */
export async function POST(req: Request) {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  const { after } = ((await req.json().catch(() => null)) ?? {}) as { after?: unknown };
  return passOn("/v1/voice/listen", { method: "POST", body: typeof after === "string" ? { after } : {} }, []);
}
