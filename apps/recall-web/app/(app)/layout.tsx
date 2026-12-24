import type { MemoryCounts } from "@dosinex/recall";
import { InviteHere } from "@/components/install";
import { Shell } from "@/components/shell";
import { load, requirePerson } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, counts] = await Promise.all([requirePerson(), load<MemoryCounts>("/v1/memory/counts")]);
  return (
    <Shell name={me.name} isDemo={me.isDemo} toCheck={counts.waiting} plan={me.plan}>
      {children}
      <InviteHere on={me.features.install} />
    </Shell>
  );
}
