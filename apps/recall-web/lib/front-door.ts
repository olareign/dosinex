import "server-only";
import { DEFAULT_RECALL_SETTINGS, type Pass, passesOnSale } from "@dosinex/recall/admin";
import type { OpenDoor, VideoPlan } from "@dosinex/recall";
import { connection } from "next/server";
import { env } from "./env";

/**
 * What the public pages need from the API: is the demo open, and today's prices. Kept for five minutes. The pages never
 * wait long for it: while the API is waking up they show the prices Recall ships with.
 */
export async function frontDoor(): Promise<{
  demo: boolean;
  connect: boolean;
  passes: Pass[];
  freePractices: number;
  freeVideo: VideoPlan;
  selling: boolean;
  sharing: boolean;
  live: boolean;
  install: boolean;
  desktop: boolean;
}> {
  // Drawn for each visit, never while building: the build has no secrets, and would freeze that day's prices.
  await connection();
  const { RECALL_API_URL, RECALL_WEB_SECRET, DEMO_ENABLED, DOSINEX_URL } = env();
  const door = await fetch(new URL("/v1/open", RECALL_API_URL), {
    headers: { "x-recall-web": RECALL_WEB_SECRET, "x-client-ip": "public-pages" },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(1500),
  }).then(
    async (r) => (r.ok ? ((await r.json()) as OpenDoor) : null),
    () => null,
  );
  return {
    demo: DEMO_ENABLED && (door?.demo ?? true),
    connect: door?.connect ?? false,
    passes: passesOnSale(door?.passes ?? DEFAULT_RECALL_SETTINGS.passes),
    // Missing from an API that is one release behind.
    freePractices: door?.freePractices ?? DEFAULT_RECALL_SETTINGS.freePractices,
    freeVideo: door?.freeVideo ?? DEFAULT_RECALL_SETTINGS.freeVideo,
    selling: door?.selling ?? false,
    sharing: door?.sharing ?? false,
    install: door?.install ?? DEFAULT_RECALL_SETTINGS.features.install,
    desktop: door?.desktop ?? false,
    live: new URL(DOSINEX_URL).hostname === "dosinex.com",
  };
}
