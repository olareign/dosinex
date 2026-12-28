import type { PlannedCall, SavedCv } from "@dosinex/recall";
import type { Metadata } from "next";
import { QuickCall } from "@/components/quick-call";
import { load, requirePerson } from "@/lib/session";
import "@/components/quick-call.css";

export const metadata: Metadata = { title: "Start a call" };

/** The desktop app shows this in a small window when the person presses its shortcut in any app. */
export default async function QuickPage() {
  const { features } = await requirePerson();
  const open = features.live && features.desktop;
  const [planned, cvs] = await Promise.all([
    open ? load<PlannedCall[]>("/v1/calls/planned") : [],
    open && features.callCvs ? load<SavedCv[]>("/v1/cvs") : [],
  ]);
  return <QuickCall open={open} planned={planned[0] ?? null} cvId={cvs.find((c) => c.next)?.id ?? null} />;
}
