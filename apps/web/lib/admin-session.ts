import "server-only";
import { can, type AdminCapability } from "@dosinex/shared";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { adminKeys, hashToken } from "./admin-auth/secrets";
import { adminAuth, CHALLENGE_MS, type AdminAuth } from "./admin-auth/service";
import { sendEmail } from "./email";
import { env, publicSiteUrl } from "./env";
import { adminAccounts } from "./store";
import type { AdminRecord } from "./store/admins";

/*
 * The admin's own sign-in, separate from the site's: its own cookie, its own accounts, eight hours at most. A
 * browser can be remembered for 30 days, which saves the code but never the password. Being signed in to a Dosinex page as a member gives nothing here, whoever they are.
 */

const production = () => env().NODE_ENV === "production";
// `__Host-` makes the browser itself refuse the cookie unless it is Secure, for this exact host and the whole site, so
// a page on another subdomain (name.dosinex.com) can neither read nor plant it.
const sessionCookie = () => (production() ? "__Host-dosinex-admin" : "dosinex-admin");
const stepCookie = () => (production() ? "__Host-dosinex-admin-step" : "dosinex-admin-step");
const deviceCookie = () => (production() ? "__Host-dosinex-admin-device" : "dosinex-admin-device");
const options = (expires: Date) =>
  ({ httpOnly: true, secure: production(), sameSite: "strict", path: "/", expires }) as const;

/** Null when ADMIN_ENCRYPTION_KEY is not set: the console is off. */
export function auth(): AdminAuth | null {
  const secret = env().ADMIN_ENCRYPTION_KEY;
  if (!secret) return null;
  return adminAuth({
    store: adminAccounts(),
    keys: adminKeys(secret),
    send: sendEmail,
    origin: publicSiteUrl().origin,
  });
}

/** The signed-in admin, read from the database once per request, or null. */
export const currentAdmin = cache(async (): Promise<AdminRecord | null> => {
  const token = (await cookies()).get(sessionCookie())?.value;
  if (!token || !env().ADMIN_ENCRYPTION_KEY) return null;
  return adminAccounts().bySession(hashToken(token), new Date());
});

/**
 * The signed-in admin, or off to the admin sign-in. With a capability, someone whose role lacks it gets "not found".
 * Every page and every Server Action under /admin starts here: hiding a button is never the check.
 */
export async function requireAdmin(capability?: AdminCapability): Promise<AdminRecord> {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  if (capability && !can(admin.role, capability)) notFound();
  return admin;
}

// ── Cookies (Server Actions only) ───────────────────────────────────────────

/** This browser's own session, so a password change can keep it and end the others. */
export async function sessionToken(): Promise<string | null> {
  return (await cookies()).get(sessionCookie())?.value ?? null;
}
export async function openSession(token: string, expiresAt: Date): Promise<void> {
  const jar = await cookies();
  jar.set(sessionCookie(), token, options(expiresAt));
  // Not `delete`: the browser only accepts a change to a `__Host-` cookie that is itself marked Secure.
  jar.set(stepCookie(), "", options(new Date(0)));
}
export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(sessionCookie())?.value;
  // The browser forgets first, so a database problem cannot leave someone signed in on a shared computer.
  jar.set(sessionCookie(), "", options(new Date(0)));
  if (token) await adminAccounts().endSession(hashToken(token), new Date());
}
/** Kept through signing out: that ends the session, not the 30 days this browser is remembered for. */
export async function rememberDevice(device: { token: string; expiresAt: Date }): Promise<void> {
  (await cookies()).set(deviceCookie(), device.token, options(device.expiresAt));
}
export async function deviceToken(): Promise<string | null> {
  return (await cookies()).get(deviceCookie())?.value ?? null;
}
export async function rememberStep(token: string): Promise<void> {
  (await cookies()).set(stepCookie(), token, options(new Date(Date.now() + CHALLENGE_MS)));
}
export async function stepToken(): Promise<string | null> {
  return (await cookies()).get(stepCookie())?.value ?? null;
}
