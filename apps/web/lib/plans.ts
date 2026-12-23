import "server-only";
import { DEFAULT_SETTINGS, pricedProducts, readSettings, type PlatformSettings } from "@dosinex/shared";
import { unstable_cache } from "next/cache";
import { db } from "./db";

export const SETTINGS_TAG = "platform-settings";

/** The settings in force right now. Use this wherever a limit or a switch is enforced. Fails if they can't be read. */
export async function currentSettings(): Promise<PlatformSettings> {
  return (await readSettings(db())).settings;
}

export const candidateAllowance = (s: PlatformSettings) => ({
  trial: s.recruiter.trialCandidates,
  paid: s.recruiter.paidCandidates,
});

/**
 * For showing prices and limits on pages. Cached until an Owner saves. If the database can't be read the page shows
 * the defaults rather than breaking; what is charged and enforced never comes from here.
 */
export async function shownPlans() {
  let settings: PlatformSettings;
  try {
    // Made here, not at module level, so code that only enforces limits never needs the cache.
    settings = await unstable_cache(currentSettings, [SETTINGS_TAG], { tags: [SETTINGS_TAG], revalidate: 300 })();
  } catch (err) {
    console.error("[plans] showing default prices:", err instanceof Error ? err.message : err);
    settings = DEFAULT_SETTINGS;
  }
  const products = pricedProducts(settings);
  // Lead with the month when it is on sale; otherwise whatever is, so a page never advertises what can't be bought.
  const talent = [products.talent_7, products.talent_30, products.talent_90].filter(
    (p) => settings.prices[p.id].onSale,
  );
  const lead = talent.find((p) => p.id === "talent_30") ?? talent[0] ?? products.talent_30;
  return { ...settings, products, talent, lead, from: talent[0] ?? lead };
}
