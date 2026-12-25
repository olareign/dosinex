import { z } from "zod";

/*
 * What can be bought, and what being paid up means. Prices are proposals (see docs/decisions.md) and are kept here, in
 * one place, so the pricing page, the checkout and the settlement all agree. Money is an integer in kobo.
 */

export const PRODUCT_IDS = ["talent_7", "talent_30", "talent_90", "recruiter_30"] as const;
export const ProductId = z.enum(PRODUCT_IDS);
export type ProductId = z.infer<typeof ProductId>;

export type Audience = "talent" | "recruiter";

export type Product = {
  id: ProductId;
  audience: Audience;
  name: string;
  days: number;
  amountKobo: number;
  blurb: string;
};

export const PRODUCTS: Record<ProductId, Product> = {
  talent_7: {
    id: "talent_7",
    audience: "talent",
    name: "Pro Starter",
    days: 7,
    amountKobo: 1_500_00,
    blurb: "For one application this week.",
  },
  talent_30: {
    id: "talent_30",
    audience: "talent",
    name: "Pro Plus",
    days: 30,
    amountKobo: 3_000_00,
    blurb: "For a month of applying.",
  },
  talent_90: {
    id: "talent_90",
    audience: "talent",
    name: "Pro Elite",
    days: 90,
    amountKobo: 7_500_00,
    blurb: "For a full job search. Best value.",
  },
  recruiter_30: {
    id: "recruiter_30",
    audience: "recruiter",
    name: "Recruiter for 30 days",
    days: 30,
    amountKobo: 20_000_00,
    blurb: "Search, shortlist and contact professionals for a month.",
  },
};

/** The free trial a new recruiter account starts with. */
export const RECRUITER_TRIAL_DAYS = 14;

export const productsFor = (audience: Audience): Product[] =>
  Object.values(PRODUCTS).filter((p) => p.audience === audience);

/** ₦3,000 — whole naira when there are no kobo. Display only; never parse this back. */
export function formatNaira(kobo: number): string {
  const naira = kobo / 100;
  return `₦${naira.toLocaleString("en-NG", { minimumFractionDigits: Number.isInteger(naira) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The end of a pass bought now: it adds to time still left, so buying early never wastes days. */
export function extendFrom(current: Date | null, now: Date, days: number): Date {
  const start = current && current > now ? current : now;
  return new Date(start.getTime() + days * DAY_MS);
}

/** Pro now: moved to Pro by hand (no end date), or a bought pass that has not run out. */
export function isPro(account: { plan: "free" | "pro"; proUntil?: string }, now: Date = new Date()): boolean {
  if (account.plan === "pro") return true;
  return account.proUntil !== undefined && new Date(account.proUntil) > now;
}

export type RecruiterAccess = { active: boolean; reason: "trial" | "paid" | "expired"; until: string };

/** A recruiter can search while the trial or a paid month lasts, whichever ends later. */
export function recruiterAccess(
  r: { trialUntil: string; paidUntil?: string },
  now: Date = new Date(),
): RecruiterAccess {
  const trial = new Date(r.trialUntil);
  const paid = r.paidUntil ? new Date(r.paidUntil) : null;
  if (paid && paid > now && paid >= trial) return { active: true, reason: "paid", until: r.paidUntil! };
  if (trial > now) return { active: true, reason: "trial", until: r.trialUntil };
  if (paid && paid > now) return { active: true, reason: "paid", until: r.paidUntil! };
  const last = paid && paid > trial ? r.paidUntil! : r.trialUntil;
  return { active: false, reason: "expired", until: last };
}

/** Paystack references we create: unique, and recognisably ours in their dashboard. */
export const newReference = (): string => `dsx_${crypto.randomUUID().replaceAll("-", "")}`;

/** The receipt's number as printed. A payment settled before numbers existed has none, and shows its reference only. */
export const receiptLabel = (no: number): string => `RCT-${String(no).padStart(6, "0")}`;

/* ── What a person is on now: the metal tag on their dashboard ── */

/** Bought passes by length, and `pro` for someone moved to Pro by hand, who has no end date. */
export const PLAN_TIERS = ["starter", "plus", "elite", "pro"] as const;
export type PlanTier = (typeof PLAN_TIERS)[number];

const TIER: Partial<Record<ProductId, Exclude<PlanTier, "pro">>> = {
  talent_7: "starter",
  talent_30: "plus",
  talent_90: "elite",
};
export const TIER_NAMES: Record<PlanTier, string> = { starter: "Starter", plus: "Plus", elite: "Elite", pro: "Pro" };
export const tierOf = (product: ProductId): PlanTier | null => TIER[product] ?? null;

export type PaidPass = { reference: string; product: ProductId; settledAt: string };
export type PassSpan = PaidPass & { from: string; until: string };

/** The days each pass covers. One bought early starts where the one before it ends, the same way settling adds days. */
export function passSpans(passes: readonly PaidPass[]): PassSpan[] {
  let end: Date | null = null;
  return [...passes]
    .sort((a, b) => a.settledAt.localeCompare(b.settledAt))
    .map((p) => {
      const paid = new Date(p.settledAt);
      const from: Date = end && end > paid ? end : paid;
      const until = extendFrom(end, paid, PRODUCTS[p.product].days);
      end = until;
      return { ...p, from: from.toISOString(), until: until.toISOString() };
    });
}

export type PlanTag = {
  tier: PlanTier;
  name: string;
  /** None for someone moved to Pro by hand. */
  until?: string;
  /** Part days count as a day, so it says 1 until the very end. */
  daysLeft?: number;
  /** How much of the time is still left, from 1 to 0: what the ring around the tag shows. */
  left: number;
};

/**
 * The tag for the plan someone is on, or null when they are not on one, so it goes the moment a plan ends. With more
 * than one pass still to run it is the longest of them, so buying a bigger plan shows at once.
 */
export function planTag(
  account: { plan: "free" | "pro"; proUntil?: string },
  passes: readonly PaidPass[],
  now: Date = new Date(),
): PlanTag | null {
  if (!isPro(account, now)) return null;
  if (account.plan === "pro" || !account.proUntil) return { tier: "pro", name: TIER_NAMES.pro, left: 1 };
  const running = passSpans(passes).filter((s) => TIER[s.product] && new Date(s.until) > now);
  const biggest = [...running].sort((a, b) => PRODUCTS[b.product].days - PRODUCTS[a.product].days)[0];
  const tier = biggest ? TIER[biggest.product]! : "pro";
  const end = new Date(account.proUntil).getTime();
  const start = running[0] ? new Date(running[0].from).getTime() : now.getTime();
  const remaining = end - now.getTime();
  return {
    tier,
    name: TIER_NAMES[tier],
    until: account.proUntil,
    daysLeft: Math.ceil(remaining / DAY_MS),
    left: Math.min(1, Math.max(0, remaining / Math.max(1, end - start))),
  };
}
