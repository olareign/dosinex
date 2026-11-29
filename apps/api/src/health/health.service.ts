import type { Db } from "@dosinex/shared";

export type Health = { status: "ok" | "down"; db: "up" | "down"; redis: "up" | "down" | "off" };

type Pinger = { ping(): Promise<unknown>; status?: string; connect?(): Promise<unknown> } | null;

/**
 * Up when the database answers. Redis is reported but never fails the check: without it only the background jobs pause
 * (BullMQ reconnects by itself), and Render should keep serving requests meanwhile.
 */
export async function checkHealth(db: Db, redis: Pinger): Promise<Health> {
  const dbUp = await db.query("select 1 as ok").then(
    () => true,
    () => false,
  );
  let redisState: Health["redis"] = "off";
  if (redis) {
    try {
      if (redis.status === "wait" && redis.connect) await redis.connect();
      await redis.ping();
      redisState = "up";
    } catch {
      redisState = "down";
    }
  }
  return { status: dbUp ? "ok" : "down", db: dbUp ? "up" : "down", redis: redisState };
}
