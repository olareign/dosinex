import { PeopleList } from "@/components/admin/recall/PeopleList";
import type { SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";

export default async function RecallWaiting({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin("recall.view");
  return <PeopleList waiting admin={admin} search={searchParams} />;
}
