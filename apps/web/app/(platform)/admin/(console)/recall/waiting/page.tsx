import { PeopleList } from "@/components/admin/recall/PeopleList";
import type { SearchParams } from "@/lib/admin-query";

export default function RecallWaiting({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <PeopleList waiting search={searchParams} />;
}
