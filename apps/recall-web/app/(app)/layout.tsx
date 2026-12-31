import type { MemoryCounts } from "@dosinex/recall";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppFrame } from "@/components/app-frame";
import { InviteHere } from "@/components/install";
import { Shell, ShellSoon } from "@/components/shell";
import { SESSION } from "@/lib/api";
import { inDesktopApp } from "@/lib/app-mode";
import { timeLeft } from "@/lib/pass-time";
import { load, requirePerson } from "@/lib/session";

/** The menu and the shape of the page show at once. Who it is, and what is theirs, follows when the server answers. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await cookies()).has(SESSION)) redirect("/sign-in?ended=1");
  // The desktop app is only for starting a call and practising: no menu, no dashboard.
  if (await inDesktopApp()) return <AppFrame>{children}</AppFrame>;
  return (
    <Suspense fallback={<ShellSoon />}>
      <Mine>{children}</Mine>
    </Suspense>
  );
}
async function Mine({ children }: { children: React.ReactNode }) {
  const [me, counts] = await Promise.all([requirePerson(), load<MemoryCounts>("/v1/memory/counts")]);
  return (
    <Shell
      name={me.name}
      isDemo={me.isDemo}
      toCheck={counts.waiting}
      plan={me.plan}
      left={me.plan.pass?.tier ? timeLeft(me.plan.pass) : null}
      welcome={me.features.welcome ?? true}
    >
      {children}
      <InviteHere on={me.features.install} desktop={me.features.desktop} />
    </Shell>
  );
}
