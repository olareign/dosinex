import { PeopleList } from "@/components/admin/recall/PeopleList";
import type { SearchParams } from "@/lib/admin-query";

export default function RecallPeople({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <PeopleList search={searchParams} />;
}
