import type { Practice } from "@dosinex/recall";
import type { Metadata } from "next";
import { Session } from "@/components/session";
import { inDesktopApp } from "@/lib/app-mode";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Practice" };

/** Always read afresh: what happens on this page is not all done through actions. */
export const unstable_dynamicStaleTime = 0;

export default async function PracticeSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { features, voice } = await requirePerson();
  return (
    <Session
      key={id}
      first={await load<Practice>(`/v1/practices/${encodeURIComponent(id)}`)}
      canSpeak={features.speaking}
      voice={voice}
      makesCues={features.cues}
      desk={await inDesktopApp()}
    />
  );
}
