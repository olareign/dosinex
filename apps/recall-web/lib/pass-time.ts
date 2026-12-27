import { PASS_TIER, type PassNow } from "@dosinex/recall";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export type TimeLeft = { text: string; part: number };

/** How long a pass still runs, in words, and as a part of its full length for the ring around the coin. */
export function timeLeft({ endsAt, tier }: Pick<PassNow, "endsAt" | "tier">, now = Date.now()): TimeLeft {
  const ms = Math.max(0, Date.parse(endsAt) - now);
  const full = Object.entries(PASS_TIER).find(([, name]) => name === tier)?.[0];
  const some = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} left`;
  return {
    text:
      ms < HOUR
        ? "Less than an hour left"
        : ms < DAY
          ? some(Math.floor(ms / HOUR), "hour")
          : some(Math.ceil(ms / DAY), "day"),
    // A given pass, or two added together, can run longer than the usual one.
    part: full ? Math.min(1, ms / (Number(full) * DAY)) : 1,
  };
}
