import { z } from "zod";

/*
 * What can be bought, and what being paid up means. Prices are proposals (see docs/decisions.md) and are kept here, in
 * one place, so the pricing page, the checkout and the settlement all agree. Money is an integer in kobo.
 */

export const PRODUCT_IDS = ["talent_7", "talent_30", "talent_90", "recruiter_30", "business_30"] as const;
export const ProductId = z.enum(PRODUCT_IDS);
export type ProductId = z.infer<typeof ProductId>;

export type Audience = "talent" | "recruiter";

/** The hiring plans. Business ranks above Recruiter: it has the bigger monthly assessment allowance. */
export const RECRUITER_TIERS = ["recruiter", "business"] as const;
export type RecruiterTier = (typeof RECRUITER_TIERS)[number];

export type Product = {
  id: ProductId;
  audience: Audience;
  name: string;
  days: number;
  amountKobo: number;
  blurb: string;
  /** Set on hiring plans: which tier a payment puts the account on. */
  tier?: RecruiterTier;
};

export const PRODUCTS: Record<ProductId, Product> = {
  talent_7: {
    id: "talent_7",
    audience: "talent",
    name: "Pro for 7 days",
    days: 7,
    amountKobo: 1_500_00,
    blurb: "For one application this week.",
  },
  talent_30: {
    id: "talent_30",
    audience: "talent",
    name: "Pro for 30 days",
    days: 30,
    amountKobo: 3_000_00,
    blurb: "For a month of applying.",
  },
  talent_90: {
    id: "talent_90",
    audience: "talent",
    name: "Pro for 90 days",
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
    tier: "recruiter",
  },
  business_30: {
    id: "business_30",
    audience: "recruiter",
    name: "Business for 30 days",
    days: 30,
    amountKobo: 50_000_00,
    blurb: "Everything in Recruiter, with 50 assessment candidates a month.",
    tier: "business",
  },
};

/** Nigerian VAT. Prices are VAT-inclusive, so the VAT is a part of the price, not an extra charge. */
export const VAT_PERCENT = 7.5;

/** The VAT inside a VAT-inclusive price, in kobo: price x 7.5 / 107.5, rounded to the nearest kobo. */
export const vatIncluded = (amountKobo: number): number => Math.round((amountKobo * 75) / 1075);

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

/** A paid month beats a lower tier still running: buying Recruiter while Business is active is refused. */
export const outranks = (a: RecruiterTier, b: RecruiterTier): boolean =>
  RECRUITER_TIERS.indexOf(a) > RECRUITER_TIERS.indexOf(b);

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
