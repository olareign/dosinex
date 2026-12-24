import { z } from "zod";
import { formatNaira, PRODUCT_IDS, PRODUCTS, RECRUITER_TRIAL_DAYS, type Product, type ProductId } from "./billing.js";
import type { Db } from "./db.js";

/*
 * What an Owner can change without a release: prices, what each plan allows, and which features are on. Read by the web
 * app and the API, so a price on a page, the amount charged and the limit enforced always come from one place.
 */

export const PRICE_MIN_KOBO = 100_00;
export const PRICE_MAX_KOBO = 10_000_000_00;

const whole = (min: number, max: number) =>
  z
    .number("Enter a number.")
    .int("Use a whole number.")
    .min(min, `At least ${min}.`)
    .max(max, `At most ${max.toLocaleString("en-NG")}.`);

const price = (id: ProductId) =>
  z
    .object({
      amountKobo: z
        .number("Enter a price.")
        .int()
        .min(PRICE_MIN_KOBO, `At least ${formatNaira(PRICE_MIN_KOBO)}.`)
        .max(PRICE_MAX_KOBO, `At most ${formatNaira(PRICE_MAX_KOBO)}.`),
      onSale: z.boolean(),
    })
    .default({ amountKobo: PRODUCTS[id].amountKobo, onSale: true });

/** Null means no limit of our own (the page itself still holds at most 100). */
const projects = whole(1, 100).nullable().default(null);

export const PlatformSettings = z.object({
  prices: z
    .object(Object.fromEntries(PRODUCT_IDS.map((id) => [id, price(id)])) as Record<ProductId, ReturnType<typeof price>>)
    .prefault({}),
  free: z
    .object({
      projects,
      savedCvs: whole(0, 50).default(3),
      aiRunsPerDay: whole(0, 500).default(5),
    })
    .prefault({}),
  pro: z
    .object({
      projects,
      savedCvs: whole(0, 100).default(10),
      aiRunsPerDay: whole(0, 500).default(15),
      claudeRunsPerDay: whole(0, 500).default(20),
    })
    .prefault({}),
  recruiter: z
    .object({
      trialDays: whole(0, 90).default(RECRUITER_TRIAL_DAYS),
      trialCandidates: whole(0, 1000).default(5),
      paidCandidates: whole(0, 10_000).default(10),
    })
    .prefault({}),
  features: z
    .object({
      tailoring: z.boolean().default(true),
      cvReading: z.boolean().default(true),
      sourcing: z.boolean().default(true),
      assessments: z.boolean().default(true),
      payments: z.boolean().default(true),
      install: z.boolean().default(true),
    })
    .prefault({}),
  // Every way of rewarding keeps its own numbers, so switching between them loses nothing.
  referrals: z
    .object({
      enabled: z.boolean().default(false),
      countsOn: z.enum(["first_payment", "signup"]).default("first_payment"),
      reward: z.enum(["fixed", "percent", "discount", "free_days"]).default("fixed"),
      payout: z.enum(["cash", "credit"]).default("cash"),
      fixedKobo: z
        .number("Enter an amount.")
        .int()
        .min(PRICE_MIN_KOBO, `At least ${formatNaira(PRICE_MIN_KOBO)}.`)
        .max(PRICE_MAX_KOBO, `At most ${formatNaira(PRICE_MAX_KOBO)}.`)
        .default(500_00),
      percent: whole(1, 100).default(10),
      discountPercent: whole(1, 100).default(20),
      everyReferrals: whole(1, 1000).default(5),
      freeDays: whole(1, 366).default(30),
    })
    .refine((r) => r.reward !== "percent" || r.countsOn === "first_payment", {
      path: ["countsOn"],
      message: "A share of a payment can only count when they first pay.",
    })
    .prefault({}),
});
export type ReferralSettings = z.infer<typeof PlatformSettings>["referrals"];
export type PlatformSettings = z.infer<typeof PlatformSettings>;
export type FeatureName = keyof PlatformSettings["features"];

export const DEFAULT_SETTINGS: PlatformSettings = PlatformSettings.parse({});

export const FEATURE_LABELS: Record<FeatureName, { label: string; off: string }> = {
  tailoring: { label: "AI CV tailoring", off: "Nobody can tailor a CV. Saved versions stay." },
  cvReading: { label: "AI CV import", off: "Imported CVs are read by the basic reader only." },
  sourcing: { label: "AI help for recruiters", off: "No plain-language search, summaries or drafted messages." },
  assessments: { label: "Sending assessments", off: "No new invitations. Candidates already invited can finish." },
  install: { label: "Invitation to get the app", off: "Nobody is invited. “Get the app” stays in the menu." },
  payments: { label: "Taking payments", off: "Nothing new can be bought. Passes already paid for still run." },
};

/** The settings in force, and the version to send back when saving (0 before anything was ever saved). */
export async function readSettings(db: Db): Promise<{ settings: PlatformSettings; version: number }> {
  const [row] = await db.query<{ value: unknown; version: number }>(
    "select value, version from platform_settings where id = 1",
  );
  return row
    ? { settings: PlatformSettings.parse(row.value), version: row.version }
    : { settings: DEFAULT_SETTINGS, version: 0 };
}

/** The catalogue as it is sold today: the code's products with the current price on each. */
export const pricedProducts = (s: PlatformSettings): Record<ProductId, Product> =>
  Object.fromEntries(PRODUCT_IDS.map((id) => [id, { ...PRODUCTS[id], amountKobo: s.prices[id].amountKobo }])) as Record<
    ProductId,
    Product
  >;

const LIMIT_LABELS: Record<string, string> = {
  "free.projects": "Free projects",
  "free.savedCvs": "Free saved CVs",
  "free.aiRunsPerDay": "Free AI runs a day",
  "pro.projects": "Pro projects",
  "pro.savedCvs": "Pro saved CVs",
  "pro.aiRunsPerDay": "Pro AI runs a day",
  "pro.claudeRunsPerDay": "Pro Claude runs a day",
  "recruiter.trialDays": "Recruiter trial days",
  "recruiter.trialCandidates": "Trial candidates",
  "recruiter.paidCandidates": "Paid candidates a month",
};

const REFERRAL_REWARDS: Record<ReferralSettings["reward"], (r: ReferralSettings) => string> = {
  fixed: (r) => `${formatNaira(r.fixedKobo)}${r.payout === "credit" ? " credit" : ""}`,
  percent: (r) => `${r.percent}% of what they first pay${r.payout === "credit" ? ", as credit" : ""}`,
  discount: (r) => `${r.discountPercent}% off your next pass`,
  free_days: (r) => `${r.freeDays} free days of Pro`,
};

/** The reward in words, such as "₦500 for every person" or "30 free days of Pro for every 5 people". */
export const describeReward = (r: ReferralSettings): string =>
  `${REFERRAL_REWARDS[r.reward](r)} for every ${r.reward === "free_days" && r.everyReferrals > 1 ? `${r.everyReferrals} people` : "person"}`;

/** What changed, in words, for the admin history. Empty when nothing did. */
export function describeChanges(before: PlatformSettings, after: PlatformSettings): string[] {
  const out: string[] = [];
  for (const id of PRODUCT_IDS) {
    const [a, b] = [before.prices[id], after.prices[id]];
    if (a.amountKobo !== b.amountKobo)
      out.push(`${PRODUCTS[id].name}: ${formatNaira(a.amountKobo)} to ${formatNaira(b.amountKobo)}`);
    if (a.onSale !== b.onSale) out.push(`${PRODUCTS[id].name}: ${b.onSale ? "put on sale" : "taken off sale"}`);
  }
  for (const [path, label] of Object.entries(LIMIT_LABELS)) {
    const [group, key] = path.split(".") as ["free", "projects"];
    const [a, b] = [before[group][key], after[group][key]];
    if (a !== b) out.push(`${label}: ${a ?? "no limit"} to ${b ?? "no limit"}`);
  }
  for (const name of Object.keys(FEATURE_LABELS) as FeatureName[])
    if (before.features[name] !== after.features[name])
      out.push(`${FEATURE_LABELS[name].label}: switched ${after.features[name] ? "on" : "off"}`);
  const [a, b] = [before.referrals, after.referrals];
  if (a.enabled !== b.enabled) out.push(`Referrals: switched ${b.enabled ? "on" : "off"}`);
  if (describeReward(a) !== describeReward(b)) out.push(`Referral reward: ${describeReward(b)}`);
  if (a.countsOn !== b.countsOn)
    out.push(`A referral counts: ${b.countsOn === "signup" ? "at sign-up" : "when they first pay"}`);
  return out;
}
