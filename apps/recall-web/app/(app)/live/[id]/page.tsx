import type { Call } from "@dosinex/recall";
import type { Metadata } from "next";
import { LiveCall } from "@/components/live-call";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Live call" };

export default async function LiveCallPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sample?: string }>;
}) {
  const [{ id }, { sample }] = await Promise.all([params, searchParams]);
  const { voice } = await requirePerson();
  return (
    <LiveCall
      key={id}
      first={await load<Call>(`/v1/calls/${encodeURIComponent(id)}`)}
      voice={voice}
      sample={sample === "1"}
    />
  );
}
