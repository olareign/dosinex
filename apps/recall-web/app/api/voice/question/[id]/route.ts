import { fromHere, passOn } from "@/lib/api";

/** One question read out in a natural voice. 204: the browser reads it itself. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  const { id } = await params;
  return passOn(`/v1/questions/${encodeURIComponent(id)}/voice`, { signal: req.signal }, ["cache-control"]);
}
