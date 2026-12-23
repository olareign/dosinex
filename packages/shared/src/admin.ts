import { z } from "zod";

/*
 * Who can do what in the admin console. This is the only place it is written down: pages, Server Actions and menus all
 * ask `can(role, capability)` and never compare role names themselves. Fixed roles on purpose, no custom permissions.
 */

export const ADMIN_ROLES = ["owner", "manager", "support", "finance"] as const;
export const AdminRole = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof AdminRole>;

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: "Owner",
  manager: "Manager",
  support: "Support",
  finance: "Finance",
};

/** One plain sentence per role, shown when inviting someone and on their own overview. */
export const ADMIN_ROLE_NOTES: Record<AdminRole, string> = {
  owner: "Sees and does everything, including plans, payments and the admin team.",
  manager: "Looks after users, recruiters, assessments and content. No payments, team or system settings.",
  support: "Helps people get back in: finds users and recruiters, signs them out and resets their AI allowance.",
  finance: "Sees payments, and the names and plans of users. No contact details.",
};

export const ADMIN_CAPABILITIES = [
  /** The list of users: names, plans and page status. */
  "users.view",
  /** One user's page, with their email address and page details. */
  "users.open",
  "users.suspend",
  "users.signout",
  "users.allowance",
  "users.plan",
  "users.delete",
  "content.view",
  "content.remove",
  "enquiries.view",
  "enquiries.delete",
  /** Recruiter accounts, with their email, roles and plan. */
  "recruiters.view",
  "recruiters.suspend",
  /** Assessments: questions, people, status and scores. Never a candidate's answers, recordings or pictures. */
  "assessments.view",
  "assessments.close",
  "payments.view",
  /** Ask Paystack what happened to a payment that never got an answer. */
  "payments.check",
  "activity.view",
  "stats.view",
  "team.manage",
  "history.view",
  "system.manage",
  /** Prices, plan limits and which features are on. Owner only: it changes what people pay. */
  "plans.manage",
  /** Dosinex Recall, managed from the same dashboard. The names of the people in it and how much it is used. */
  "recall.view",
  /** One person's Recall page and their email. Counts only, never what they wrote or said. */
  "recall.open",
  /** Sign someone out of Recall, or give back what they used today. */
  "recall.help",
  /** Let people into Recall and remove them. */
  "recall.access",
  /** What Claude costs in Recall. */
  "recall.usage",
  /** Recall's prices, limits and features. Owner only. */
  "recall.manage",
  "referrals.view",
  /** Record that a referrer's reward was sent to them. */
  "referrals.pay",
] as const;
export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number];

const GRANTS: Record<AdminRole, ReadonlySet<AdminCapability>> = {
  owner: new Set(ADMIN_CAPABILITIES),
  manager: new Set<AdminCapability>([
    "users.view",
    "users.open",
    "users.suspend",
    "users.signout",
    "users.allowance",
    "content.view",
    "content.remove",
    "enquiries.view",
    "recruiters.view",
    "recruiters.suspend",
    "assessments.view",
    "assessments.close",
    "activity.view",
    "stats.view",
    "recall.view",
    "recall.open",
    "recall.help",
    "recall.access",
  ]),
  support: new Set<AdminCapability>([
    "users.view",
    "users.open",
    "users.signout",
    "users.allowance",
    "recruiters.view",
    "recall.view",
    "recall.open",
    "recall.help",
  ]),
  finance: new Set<AdminCapability>([
    "users.view",
    "payments.view",
    "payments.check",
    "referrals.view",
    "referrals.pay",
    "recall.view",
    "recall.usage",
  ]),
};

export const can = (role: AdminRole, capability: AdminCapability): boolean => GRANTS[role].has(capability);

// ── What the forms and the server both check ────────────────────────────────

export const ADMIN_PASSWORD_MIN = 12;

export const AdminEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email is too long.")
  .pipe(z.email("Enter a full email address, such as you@company.com."));

export const AdminName = z
  .string()
  .trim()
  .min(2, "Enter their full name.")
  .max(120, "Keep the name under 120 characters.");

export const AdminPassword = z
  .string()
  .min(ADMIN_PASSWORD_MIN, `Use at least ${ADMIN_PASSWORD_MIN} characters.`)
  .max(128, "Use at most 128 characters.");

/** Six digits from an authenticator app. Spaces are fine: many apps show "123 456". */
export const AdminCode = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Type all 6 digits from your app."));

export const AdminInvite = z.object({ name: AdminName, email: AdminEmail, role: AdminRole });
export type AdminInvite = z.infer<typeof AdminInvite>;
