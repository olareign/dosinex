import "server-only";
import { openOutgoing } from "@dosinex/shared/outgoing";
import { deliver, EmailError } from "./email";
import { env } from "./env";
import type { OutgoingWhy } from "./outgoing-states";
import { outgoing, type Claimed } from "./store/outgoing";

/* Sending the emails that had to wait. Each is claimed in the database first, so it is never sent by two workers. */

/** How long to leave it when both services are full. */
const REST_MS = 30 * 60_000;

export type Tried = "sent" | "waiting" | "failed" | "unsure";

async function attempt(claimed: Claimed, now: () => Date): Promise<Tried> {
  const store = outgoing();
  const stop = async (state: "failed" | "unsure", why: OutgoingWhy): Promise<Tried> => {
    await store.stopped(claimed.id, state, why, now());
    return state;
  };
  let body;
  try {
    body = openOutgoing(env().INTERNAL_API_SECRET ?? "", claimed.id, claimed.body);
  } catch {
    return stop("failed", "unreadable");
  }
  let result;
  try {
    result = await deliver({ to: claimed.to, subject: claimed.subject, ...body }, `waiting-${claimed.id}`);
  } catch (err) {
    console.error("[email] a waiting email did not go:", err instanceof Error ? err.message : err);
    // A clear no. Anything else, such as no answer or a fault at their end, may have gone out.
    const refused = err instanceof EmailError && err.status && err.status < 500 && ![408, 409].includes(err.status);
    return refused ? stop("failed", "refused") : stop("unsure", "no_answer");
  }
  if ("via" in result) {
    await store.sent(claimed.id, result.via, now());
    return "sent";
  }
  await store.wait(claimed.id, result.full, new Date(now().getTime() + REST_MS), now());
  return "waiting";
}

/** Sends what is due until nothing is left, there is no room, or time is up. */
export async function sendWaiting({
  forMs,
  now = () => new Date(),
}: {
  forMs: number;
  now?: () => Date;
}): Promise<{ sent: number; left: number }> {
  const store = outgoing();
  await store.tidy(now());
  const until = now().getTime() + forMs;
  let sent = 0;
  while (now().getTime() < until) {
    const next = await store.claimNext(now());
    if (!next) break;
    const tried = await attempt(next, now);
    if (tried === "sent") sent++;
    // No room, or no answer: the next one would fare the same.
    if (tried === "waiting" || tried === "unsure") break;
  }
  return { sent, left: (await store.counts(now())).waiting };
}

/** Sends one an admin chose. Null when it has gone or is being sent already. */
export async function sendOne(id: string, now = () => new Date()): Promise<{ to: string; tried: Tried } | null> {
  const claimed = await outgoing().claimOne(id, now());
  return claimed && { to: claimed.to, tried: await attempt(claimed, now) };
}
