import { z } from "zod";
import type { Pass } from "./admin.js";
import type { VideoPlan } from "./video.js";

/* Passes: what each one gives, and what a person has now. Prices are set in the admin dashboard. */

export const PASS_DAYS = [1, 7, 30] as const;
export type PassDays = (typeof PASS_DAYS)[number];
/**
 * What a pass gives, and whether it can be bought, until an admin says otherwise. A pass already sold keeps what it was
 * sold with.
 */
export const PASS_SHIPPED: Record<
  PassDays,
  { onSale: boolean; liveHours: number; practices: number; freeScreenshots: number } & VideoPlan
> = {
  1: {
    onSale: true,
    liveHours: 3,
    practices: 3,
    freeScreenshots: 10,
    videoMinutes: 10,
    videoDownloads: 3,
    videoSpaceMb: 200,
  },
  7: {
    onSale: true,
    liveHours: 10,
    practices: 8,
    freeScreenshots: 20,
    videoMinutes: 15,
    videoDownloads: 8,
    videoSpaceMb: 500,
  },
  30: {
    onSale: true,
    liveHours: 38,
    practices: 25,
    freeScreenshots: 30,
    videoMinutes: 20,
    videoDownloads: 20,
    videoSpaceMb: 1000,
  },
};
/** What everyone gets without a pass. */
export const FREE_VIDEO: VideoPlan = { videoMinutes: 3, videoDownloads: 1, videoSpaceMb: 100 };
export const FREE_PRACTICES = 2;
/** Live time one screenshot takes once the free ones are used, until an admin says otherwise. */
export const SCREENSHOT_MINUTES = 3;
/** The name and colour of a pass. */
export const PASS_TIER = { 1: "Bronze", 7: "Silver", 30: "Gold" } as const;
export type PassTier = (typeof PASS_TIER)[keyof typeof PASS_TIER];
export const passTier = (days: number): PassTier | null => PASS_TIER[days as keyof typeof PASS_TIER] ?? null;
export const passDays = (days: number) => (days === 1 ? "1 day" : `${days} days`);
/** "Gold pass (30 days)". */
export const passName = (days: number) => {
  const tier = passTier(days);
  return tier ? `${tier} pass (${passDays(days)})` : `${days}-day pass`;
};

/** Our references at Paystack start with this, so Dosinex knows which product a payment is for. */
export const PASS_REFERENCE = /^rcl_[a-z0-9]{32}$/;
/** The pass someone has just paid for. Paystack adds its own `reference` next to ours, so it can arrive as a list. */
export function returnedPass(param: string | string[] | undefined): string | null {
  const reference = Array.isArray(param) ? param[0] : param;
  return reference && PASS_REFERENCE.test(reference) ? reference : null;
}

export const BuyInput = z.object({
  key: z.string().min(8).max(80),
  days: z.union([z.literal(1), z.literal(7), z.literal(30)], "Choose one of the passes"),
  /** Where our web app lives, so the person comes back to it after paying. */
  site: z.url({ protocol: /^https?$/ }).max(300),
});
export type BuyInput = z.infer<typeof BuyInput>;
export const SettleInput = z.object({ reference: z.string().regex(PASS_REFERENCE) });

export const PAYMENT_STATUS = ["pending", "paid", "failed", "review"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUS)[number];
export type PassPayment = {
  reference: string;
  days: PassDays;
  amountKobo: number;
  status: PaymentStatus;
  createdAt: string;
  /** "RCL-000012", once it is paid. The demo's made-up payment has none. */
  receiptNo?: string | null;
};
export const receiptNo = (n: number) => `RCL-${String(n).padStart(6, "0")}`;
/** One payment with everything its receipt says. The parts after `paidAt` are null until it is paid. */
export type PassReceipt = PassPayment & {
  name: string;
  email: string;
  paidAt: string | null;
  endsAt: string | null;
  practices: number;
  liveSeconds: number;
};
export const PAYMENT_SORTS = ["newest", "oldest", "highest"] as const;
export type PaymentSort = (typeof PAYMENT_SORTS)[number];
/** Someone's own payments. Anything that makes no sense counts as not chosen. */
export const MyPaymentsQuery = z.object({
  search: z.string().trim().max(100).default("").catch(""),
  status: z.enum(PAYMENT_STATUS).optional().catch(undefined),
  sort: z.enum(PAYMENT_SORTS).default("newest").catch("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10).catch(10),
});
export type PassNow = {
  endsAt: string;
  practicesLeft: number;
  practices: number;
  liveSecondsLeft: number;
  liveSeconds: number;
  /**
   * Free screenshots, for everyone on the pass together, and the live time each one takes after that. Null when they are
   * not counted, as on a pass from before they were. Missing from an older API.
   */
  screenshots?: { left: number; of: number; minutes: number } | null;
  /** The best pass of their own, for the tag on the account. Null for hours that someone shared. */
  tier?: PassTier | null;
  /** That pass came from an admin, not from a payment. Both are missing from an older API. */
  given?: boolean;
};
/**
 * tester: an admin let them in, so nothing is counted. open: passes are not on sale, so nobody needs one.
 * pass, free: counted.
 */
export type PlanAccess = "tester" | "open" | "pass" | "free";
export type PlanNow = {
  access: PlanAccess;
  /** Passes can be bought now. */
  selling: boolean;
  pass: PassNow | null;
  /** Everything listened to on real calls so far, whichever pass it came from. Missing from an older API. */
  usedSeconds?: number;
};
export type Plan = PlanNow & {
  freePracticesLeft: number;
  /** Only the ones on sale. */
  passes: Pass[];
  /** The hours of a 30-day pass can be shared. Missing from an API older than saying so. */
  sharing?: boolean;
  /** Live time a screenshot takes past the free ones. Missing from an older API. */
  screenshotMinutes?: number;
  payments: PassPayment[];
};
export type SettleState = { state: PaymentStatus; days: PassDays };

/** From an hour left it is time to say so, and from half an hour to say it loudly. */
const LOW = 60 * 60;
const LAST = 30 * 60;
export type HoursNow = {
  /** Null when nothing is counted down. */
  leftSeconds: number | null;
  usedSeconds: number;
  ofSeconds: number;
  /** How much of it is used, from 0 to 1. */
  part: number;
  state: "none" | "unlimited" | "fine" | "low" | "last" | "out";
};
/** Live time used and left, in the one shape every page shows. */
export function hoursNow({ access, pass, usedSeconds = 0 }: PlanNow): HoursNow {
  if (access === "open" || access === "tester")
    return { leftSeconds: null, usedSeconds, ofSeconds: 0, part: 0, state: "unlimited" };
  if (!pass) return { leftSeconds: 0, usedSeconds, ofSeconds: 0, part: 0, state: "none" };
  const { liveSecondsLeft: left, liveSeconds: of } = pass;
  return {
    leftSeconds: left,
    usedSeconds: Math.max(0, of - left),
    ofSeconds: of,
    part: of ? Math.min(1, Math.max(0, 1 - left / of)) : 1,
    // Less than a minute shows as 0 min, and is too little to start a call with.
    state: left < 60 ? "out" : left <= LAST ? "last" : left <= LOW ? "low" : "fine",
  };
}

/** "2 h 10 min", "45 min". Rounded down, so nobody is promised a minute they do not have. */
export function sayTime(seconds: number): string {
  const m = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h} h ${m % 60} min` : `${h} h`) : `${m} min`;
}

/** What a screenshot past the free ones takes. The one line people read about it. */
export const sayExtraScreenshots = (minutes: number) =>
  `Extra screenshots use ${minutes} ${minutes === 1 ? "minute" : "minutes"} each.`;
