import type { Call } from "@dosinex/recall";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PastCall } from "@/components/remarks";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Past call" };

export default async function PastCallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePerson();
  const call = await load<Call>(`/v1/calls/${encodeURIComponent(id)}`);
  if (!call.ended) redirect(`/live/${call.id}`);
  return <PastCall key={call.id} call={call} />;
}
