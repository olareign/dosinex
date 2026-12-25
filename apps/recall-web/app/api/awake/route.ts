import { callApi, fromHere } from "@/lib/api";

/** Asked as soon as Recall opens, or is looked at again, so the server is ready by the time something is pressed. */
export async function GET(req: Request) {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  await callApi("/health", { token: null, signal: req.signal }).catch(() => undefined);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
