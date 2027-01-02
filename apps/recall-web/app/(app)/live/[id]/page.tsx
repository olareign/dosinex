import { type Call, hoursNow } from "@dosinex/recall";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LiveCall } from "@/components/live-call";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Live call" };

/** Always read afresh: what happens on this page is not all done through actions. */
export const unstable_dynamicStaleTime = 0;

export default async function LiveCallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { voice, features, speeds, fields, plan } = await requirePerson();
  const call = await load<Call>(`/v1/calls/${encodeURIComponent(id)}`);
  if (call.ended) redirect(`/past/${call.id}`);
  return (
    <LiveCall
      key={id}
      first={call}
      voice={voice}
      shots={features.screenshots}
      desktop={features.desktop}
      hide={features.hiddenCard}
      passTotal={hoursNow(plan).ofSeconds}
      speed={speeds?.start ?? null}
      fields={features.desktop ? (fields ?? []) : []}
    />
  );
}
