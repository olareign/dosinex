import "server-only";
import { DEMO_EMAIL_DOMAIN } from "@/content/demo-seed";
import { createResetToken, RESET_TOKEN_MINUTES, resolveEmail, type CredStore, type KV } from "./credential-store";
import type { Email } from "./email";
import { passwordChangedEmail, passwordResetEmail } from "./email-templates";

type Send = (email: Email) => Promise<unknown>;

type RequestDeps = {
  /** Where reset tokens live. */
  kv: KV;
  /** Where accounts and usernames live. */
  creds: CredStore;
  /** True when the email belongs to a Dosinex account (a page, or a password). */
  accountExists: (email: string) => Promise<boolean>;
  /** Rate limit for this identifier and caller; false means "slow down". */
  allow: (identifier: string) => Promise<boolean>;
  send: Send;
  /** Absolute base URL, e.g. https://dosinex.com */
  origin: string;
  /** Set when the person asked on Dosinex Recall: the link opens Recall's own page, and the email says so. */
  recall?: string;
  now?: Date;
};

/**
 * Emails a reset link to the account behind a username or email, if there is one.
 *
 * It returns nothing and never throws: the caller shows the same message whether the account
 * exists, the request was rate limited or the email failed, so the form cannot be used to find out
 * who has an account. A failed send is logged without the address.
 */
export async function requestPasswordReset(identifier: string, deps: RequestDeps): Promise<void> {
  const id = identifier.trim();
  if (!id || id.length > 254) return;
  try {
    if (!(await deps.allow(id))) return;
    const email = await resolveEmail(deps.creds, id);
    if (!email || !(await deps.accountExists(email))) return;
    // Demo accounts have no password and must never get one.
    if (email.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) return;

    const token = await createResetToken(deps.kv, email, deps.now);
    const page = deps.recall ? new URL("/new-password", deps.recall) : new URL("/reset-password", deps.origin);
    page.searchParams.set("token", token);
    const content = passwordResetEmail({
      url: page.toString(),
      email,
      expiresInMinutes: RESET_TOKEN_MINUTES,
      ...(deps.recall && { recall: { frame: deps.origin.replace(/\/$/, "") } }),
    });
    await deps.send({ to: email, ...content, nowOnly: true });
  } catch (err) {
    console.error("[auth] password reset request failed:", err instanceof Error ? err.message : err);
  }
}

/**
 * Tells an account's owner that its password changed, with a way back in if it was not them.
 * A failure is logged and swallowed: the change has already happened and must not be reported as failed.
 */
export async function sendPasswordChangedNotice(
  email: string,
  /** `recall`: only their password for Recall changed, and this is Recall's address. */
  deps: { send: Send; origin: string; recall?: string; now?: Date },
): Promise<void> {
  try {
    const origin = deps.origin.replace(/\/$/, "");
    const resetUrl = deps.recall ? new URL("/sign-in", deps.recall).toString() : `${origin}/forgot-password`;
    const changedAt = deps.now ?? new Date();
    const content = passwordChangedEmail({
      email,
      changedAt,
      resetUrl,
      ...(deps.recall && { recall: { frame: origin } }),
    });
    await deps.send({ to: email, ...content });
  } catch (err) {
    console.error("[auth] password-changed notice failed:", err instanceof Error ? err.message : err);
  }
}
