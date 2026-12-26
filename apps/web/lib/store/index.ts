import "server-only";
import { settingsStore } from "./settings";
import { db } from "../db";
import { redis } from "../redis";
import { keys } from "../redis-keys";
import { adminStore, type AdminStore } from "./admin";
import { adminHiringStore, type AdminHiringStore } from "./admin-hiring";
import { adminAccountStore, type AdminAccountStore } from "./admins";
import { billingNoticeStore } from "./billing-notices";
import { credStore, type CredStore, type KV } from "./credentials";
import { hiringStore, type HiringStore } from "./hiring";
import { installStore } from "./installs";
import { kvFor } from "./kv";
import { leadStore, type LeadStore } from "./leads";
import { outgoing } from "./outgoing";
import { referralStore } from "./referrals";
import { recruiterStore, type RecruiterStore } from "./recruiters";
import { siteStore, type SiteStore } from "./sites";
import { tailoredStore, type TailoredStore } from "./tailored";
import { userStore, type UserStore } from "./users";

/*
 * The stores the app uses. Accounts, sign-in details, enquiries and pages live in Postgres; Redis holds only what is
 * short-lived or rebuildable (reset tokens, view counters, the page index).
 */

export const credentialKv = (): KV => kvFor(redis)();
export const admin = (): AdminStore => adminStore(db);
export const adminHiring = (): AdminHiringStore => adminHiringStore(db);
export const adminAccounts = (): AdminAccountStore => adminAccountStore(db);
export const users = (): UserStore => userStore(db);
export const installs = () => installStore(db);
export const platformSettings = () => settingsStore(db);
export const billingNotices = () => billingNoticeStore(db);
export { outgoing };
export const referrals = () => referralStore(db);
export const credentialStore = (): CredStore => credStore(db);
export const leads = (): LeadStore => leadStore(db);
export const recruiters = (): RecruiterStore => recruiterStore(db);
export const hiring = (): HiringStore => hiringStore(db);
export const tailored = (): TailoredStore => tailoredStore(db);
export const sites = (): SiteStore =>
  siteStore(db, async (slug) => {
    await redis().sadd(keys.sites(), slug);
  });
