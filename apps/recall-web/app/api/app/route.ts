import { AppInstalled } from "@dosinex/recall/install";
import { api, ApiError, fromHere } from "@/lib/api";

/** A device has opened the app from its icon for the first time. Only a random id and the kind of device pass through. */
export async function POST(req: Request): Promise<Response> {
  if (!fromHere(req)) return new Response(null, { status: 403 });
  const report = AppInstalled.safeParse(await req.json().catch(() => null));
  if (!report.success) return new Response(null, { status: 400 });
  try {
    await api("/v1/open/app", { method: "POST", body: report.data, token: null });
    return new Response(null, { status: 204 });
  } catch (err) {
    if (err instanceof ApiError) return Response.json(err.problem, { status: err.status });
    throw err;
  }
}
