import { fromHere, passOn } from "@/lib/api";

/** Help during a call, one JSON line at a time. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  const { id } = await params;
  const body: unknown = await req.json().catch(() => null);
  return passOn(`/v1/calls/${encodeURIComponent(id)}/help`, { method: "POST", body }, []);
}
