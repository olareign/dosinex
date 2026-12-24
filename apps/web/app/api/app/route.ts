import { AppInstalled } from "@dosinex/recall/install";
import { allowInstallReport, clientIp } from "@/lib/ratelimit";
import { installs } from "@/lib/store";

/** A device has opened Dosinex from its icon for the first time. Only a random id and the kind of device are kept. */
export async function POST(request: Request): Promise<Response> {
  const report = AppInstalled.safeParse(await request.json().catch(() => null));
  if (!report.success) return new Response(null, { status: 400 });
  if (!(await allowInstallReport(clientIp(request.headers)))) return new Response(null, { status: 429 });
  await installs().add(report.data);
  return new Response(null, { status: 204 });
}
