import { type Call, type CallSummary, type Page, type SavedCv, hoursNow } from "@dosinex/recall";
import { redirect } from "next/navigation";
import { DesktopWorkspace } from "@/components/desktop-workspace";
import { inDesktopApp } from "@/lib/app-mode";
import { load, requirePerson } from "@/lib/session";

export const dynamic = "force-dynamic";
export default async function Workspace({ searchParams }: { searchParams: Promise<{ ended?: string }> }) {
  if (!(await inDesktopApp())) redirect("/home");
  const me = await requirePerson();
  const { ended } = await searchParams;
  const [cvs, calls] = await Promise.all([
    me.features.callCvs ? load<SavedCv[]>("/v1/cvs") : [],
    load<Page<CallSummary>>("/v1/calls"),
  ]);
  const past = calls.items.filter((c) => c.ended && !c.plannedFor);
  const last = past[0] ? await load<Call>("/v1/calls/" + encodeURIComponent(past[0].id)) : null;
  const finished =
    ended && /^[a-zA-Z0-9_-]{1,64}$/.test(ended) ? await load<Call>("/v1/calls/" + encodeURIComponent(ended)) : null;
  return (
    <DesktopWorkspace
      live={me.features.live}
      cvs={cvs}
      past={past}
      last={last}
      finished={finished}
      hours={hoursNow(me.plan)}
      screenshots={me.plan.pass?.screenshots ?? null}
      fields={me.fields ?? []}
    />
  );
}
