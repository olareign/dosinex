import "server-only";
import { claimReferral, countDue, findReferrer, ReferralCode, type ClaimResult } from "@dosinex/shared";
import { cookies } from "next/headers";
import { db } from "./db";
import { currentSettings } from "./plans";
import { referrals } from "./store";

/** Set when someone answers "Who referred you?", so the question does not come back on every page. Holds their page
 * address, so two people sharing a device are each asked. */
export const ASKED_COOKIE = "dosinex-ref-asked";

/** The referral rules, or null while referrals are switched off. A failed read hides referrals, never the page. */
export async function referralRules() {
  try {
    const { referrals: r } = await currentSettings();
    return r.enabled ? r : null;
  } catch (err) {
    console.error("[referrals] rules unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Someone's referral page, after catching up on anything that should already have counted. */
export async function myReferrals(email: string, now = new Date()) {
  await countDue(db(), now, email).catch((err: unknown) =>
    console.error("[referrals] catch-up failed:", err instanceof Error ? err.message : err),
  );
  return referrals().mine(email);
}

export const CLAIM_MESSAGES: Record<Exclude<ClaimResult, "claimed">, string> = {
  off: "Referrals are not open right now.",
  unknown_code: "We don't know that code. Check it with the person who gave it to you.",
  own_code: "That is your own code. Enter the code of the person who referred you.",
  circular: "You referred this person, so they can't be the one who referred you.",
  already: "You have already told us who referred you.",
};

/** For sign-up: an empty box is fine, a wrong code is pointed out before the account is made. */
export async function checkSignupCode(raw: string): Promise<{ code?: string; error?: string }> {
  if (!raw.trim() || !(await referralRules())) return {};
  const parsed = ReferralCode.safeParse(raw);
  if (!parsed.success || !(await findReferrer(db(), parsed.data))) return { error: CLAIM_MESSAGES.unknown_code };
  return { code: parsed.data };
}

/** After the account exists. Never undoes a sign-up: the person can still enter the code from the dashboard. */
export async function claimAtSignup(email: string, slug: string, code: string | undefined): Promise<void> {
  if (!(await referralRules())) return;
  try {
    if (code) await claimReferral(db(), email, code, new Date());
    // They have just been asked, so the pop-up stays away.
    (await cookies()).set(ASKED_COOKIE, slug, { maxAge: 365 * 86_400, path: "/", sameSite: "lax" });
  } catch (err) {
    console.error("[referrals] sign-up claim failed:", err instanceof Error ? err.message : err);
  }
}

/** Ask "Who referred you?" only of people who haven't answered. */
export async function shouldAskReferrer(email: string, slug: string): Promise<boolean> {
  if ((await cookies()).get(ASKED_COOKIE)?.value === slug || !(await referralRules())) return false;
  return !(await referrals().hasReferrer(email));
}
