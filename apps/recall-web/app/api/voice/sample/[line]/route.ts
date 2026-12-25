import { fromHere, passOn } from "@/lib/api";

/** One line of the made-up interviewer, in a natural voice. 204: the browser reads it itself. */
export async function GET(req: Request, { params }: { params: Promise<{ line: string }> }) {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  const { line } = await params;
  return passOn(`/v1/voice/sample/${encodeURIComponent(line)}`, { signal: req.signal }, ["cache-control"]);
}
