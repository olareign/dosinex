import { Shell } from "@/components/shell";
import { requirePerson } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requirePerson();
  return (
    <Shell name={me.name} isDemo={me.isDemo}>
      {children}
    </Shell>
  );
}
