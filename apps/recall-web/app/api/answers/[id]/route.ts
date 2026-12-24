import { fromHere, passOn } from "@/lib/api";

/** Sends an answer and passes the feedback on while it is being written. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  const { id } = await params;
  const body: unknown = await req.json().catch(() => null);
  // Leaving the page does not stop it: the answer is still recorded.
  return passOn(`/v1/questions/${encodeURIComponent(id)}/answers/live`, { method: "POST", body }, []);
}
