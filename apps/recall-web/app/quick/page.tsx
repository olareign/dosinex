import type { PlannedCall } from "@dosinex/recall";
import type { Metadata } from "next";
import { QuickCall } from "@/components/quick-call";
import { load, requirePerson } from "@/lib/session";
import "@/components/quick-call.css";

export const metadata: Metadata = { title: "Start a call" };

/** The desktop app shows this in a small window when the person presses its shortcut in any app. */
export default async function QuickPage() {
  const { features } = await requirePerson();
  const open = features.live && features.desktop;
  const planned = open ? await load<PlannedCall[]>("/v1/calls/planned") : [];
  return <QuickCall open={open} planned={planned[0] ?? null} />;
}
