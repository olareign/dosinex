import { Visitors } from "@/components/admin/Visitors";
import { recallRange, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";

export const metadata = { title: "Visitors" };

export default async function VisitorsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { email } = await requireAdmin("stats.view");
  return <Visitors email={email} site="dosinex" range={recallRange(await searchParams)} path="/admin/visitors" />;
}
