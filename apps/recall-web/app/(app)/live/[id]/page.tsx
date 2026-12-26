import type { Call } from "@dosinex/recall";
import type { Metadata } from "next";
import { LiveCall } from "@/components/live-call";
import { env } from "@/lib/env";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Live call" };

/** Always read afresh: what happens on this page is not all done through actions. */
export const unstable_dynamicStaleTime = 0;

const NONE: string[] = [];

export default async function LiveCallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { voice, features } = await requirePerson();
  return (
    <LiveCall
      key={id}
      first={await load<Call>(`/v1/calls/${encodeURIComponent(id)}`)}
      voice={voice}
      shots={features.screenshots}
      desktop={features.desktop}
      hide={features.hiddenCard}
      extensions={features.extension ? env().RECALL_EXTENSION_IDS : NONE}
    />
  );
}
