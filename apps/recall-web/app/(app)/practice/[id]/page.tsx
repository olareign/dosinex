import type { Practice } from "@dosinex/recall";
import type { Metadata } from "next";
import { Session } from "@/components/session";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Practice" };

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
    />
  );
}
