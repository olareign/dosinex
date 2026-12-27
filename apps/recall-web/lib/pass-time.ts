import { PASS_TIER, type PassNow } from "@dosinex/recall";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export type TimeLeft = { text: string; part: number };

/** When a pass ends, in words that cannot be taken for its hours of live help, and as a part of its full length for the ring around the coin. */
export function timeLeft({ endsAt, tier }: Pick<PassNow, "endsAt" | "tier">, now = Date.now()): TimeLeft {
  const ms = Math.max(0, Date.parse(endsAt) - now);
  const full = Object.entries(PASS_TIER).find(([, name]) => name === tier)?.[0];
  const some = (n: number, unit: string) => `Ends in ${n} ${unit}${n === 1 ? "" : "s"}`;
  return {
    text:
      ms < HOUR
        ? "Ends within the hour"
        : ms < DAY
          ? some(Math.floor(ms / HOUR), "hour")
          : some(Math.ceil(ms / DAY), "day"),
    // A given pass, or two added together, can run longer than the usual one.
    part: full ? Math.min(1, ms / (Number(full) * DAY)) : 1,
  };
}
