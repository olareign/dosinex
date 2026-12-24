import type { EmailState, EmailWhy, PersonStatus, Range } from "@dosinex/recall/admin";
import type { Tone } from "@/lib/admin-dashboard";

/* Words and figures the Recall pages share. Pure, so the server pages, the chart and the tests all use the same ones. */

export const PERSON_LABEL: Record<PersonStatus, { label: string; tone: Tone }> = {
  waiting: { label: "Waiting", tone: "amber" },
  free: { label: "Free access", tone: "blue" },
  member: { label: "No pass yet", tone: "grey" },
  removed: { label: "Access removed", tone: "grey" },
};
export const EMAIL_LABEL: Record<EmailState, { label: string; tone: Tone }> = {
  waiting: { label: "Going out", tone: "grey" },
  sent: { label: "Sent", tone: "green" },
  failed: { label: "Did not go out", tone: "red" },
};
export const EMAIL_WHY: Record<EmailWhy, string> = {
  refused: "The email service refused this address",
  off: "Email is switched off on the Dosinex server",
  unsure: "The email service never answered, so it may have arrived",
};
export const RANGE_LABEL: Record<Range, string> = { 7: "7 days", 30: "30 days", 84: "12 weeks" };

export const count = (n: number) => n.toLocaleString("en");
/** Recall counts money in millionths of a dollar. */
export function dollars(micros: number, cents = true): string {
  const d = micros / 1_000_000;
  // A few answers cost less than a cent, which must not read as free.
  if (cents && d > 0 && d < 0.01) return "under $0.01";
  return `$${d.toLocaleString("en", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}
/** "0 MB", "under 1 MB", "340 MB", "2.4 GB". */
export function storage(bytes: number): string {
  if (bytes > 0 && bytes < 1_000_000) return "under 1 MB";
  return bytes < 1_000_000_000 ? `${Math.round(bytes / 1_000_000)} MB` : `${(bytes / 1_000_000_000).toFixed(1)} GB`;
}
/** "₦4,500", "₦25k", "₦1.2m": short enough for an axis. */
export function shortNaira(naira: number): string {
  const short = (n: number, end: string) => `₦${Number(n.toFixed(1))}${end}`;
  if (naira >= 1_000_000) return short(naira / 1_000_000, "m");
  return naira >= 10_000 ? short(naira / 1000, "k") : `₦${count(naira)}`;
}
export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

export function compared(now: number, before: number, range: Range): { text: string; tone: "up" | "down" | "same" } {
  if (!before) return { text: "Nothing earlier to compare", tone: "same" };
  const p = Math.round(((now - before) / before) * 100);
  const than = `the previous ${RANGE_LABEL[range]}`;
  if (!p) return { text: `Same as ${than}`, tone: "same" };
  return { text: `${p > 0 ? "▲" : "▼"} ${Math.abs(p)}% on ${than}`, tone: p > 0 ? "up" : "down" };
}

/** Red when the month's money is used up, amber from 80%. */
export function capUse(cost: number, cap: number): { percent: number; tone: "red" | "amber" | "green" } {
  const percent = Math.floor((cost / cap) * 100);
  return { percent, tone: percent >= 100 ? "red" : percent >= 80 ? "amber" : "green" };
}

const DAY = 86_400_000;
const date = (t: number, year: boolean) => {
  const p = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(year && { year: "numeric" }),
    timeZone: "UTC",
  }).formatToParts(t);
  return p.map((x) => (x.type === "month" ? x.value.slice(0, 3) : x.value)).join("");
};
export type Bucket = { value: number; short: string; label: string };
/** One bar a day, or one a week over twelve weeks. */
export function buckets(byDay: readonly number[], today: string): Bucket[] {
  const last = Date.parse(`${today}T00:00:00Z`);
  const at = (i: number) => last - (byDay.length - 1 - i) * DAY;
  const width = byDay.length > 31 ? 7 : 1;
  const out: Bucket[] = [];
  for (let end = byDay.length - 1; end >= 0; end -= width) {
    const start = Math.max(0, end - width + 1);
    out.unshift({
      value: sum(byDay.slice(start, end + 1)),
      short: date(at(end), false),
      label: start === end ? date(at(end), true) : `${date(at(start), false)} to ${date(at(end), true)}`,
    });
  }
  return out;
}
/** A round top for the axis, and an even step to it. */
export function scale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 };
  const p = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 2.5, 5, 10].map((x) => x * p).find((s) => max / s <= 4.001) ?? max;
  return { top: Math.ceil(max / step - 1e-9) * step, step };
}
