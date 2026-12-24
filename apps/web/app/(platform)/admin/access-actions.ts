"use server";

import { ADMIN_PASSWORD_MIN, AdminCode, AdminEmail, AdminPassword } from "@dosinex/shared";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  auth,
  deviceToken,
  endSession,
  openSession,
  rememberDevice,
  rememberStep,
  stepToken,
} from "@/lib/admin-session";
import { allowLoginAttempt, allowResetRequest, clientIp } from "@/lib/ratelimit";
import type { TurnstileAction } from "@/lib/turnstile-actions";
import { turnstileMessage, verifyTurnstile } from "@/lib/turnstile";

/** Signing in and out of the admin console, and the two email links. No session is needed for any of these. */

export type AccessState = {
  error?: string;
  email?: string;
  /** Sign-in is paused until this time (ISO). */
  pausedUntil?: string;
  /** The ten minutes between steps ran out, or the link no longer works. */
  expired?: boolean;
};
export type SetupState = AccessState & { backupCodes?: string[] };

const OFF: AccessState = { error: "Admin sign-in is not set up on this server yet." };
const text = (form: FormData, name: string) => String(form.get(name) ?? "");

async function human(form: FormData, action: TurnstileAction): Promise<string | null> {
  return turnstileMessage(await verifyTurnstile(form.get("cf-turnstile-response"), clientIp(await headers()), action));
}

export async function passwordAction(_prev: AccessState, form: FormData): Promise<AccessState> {
  const service = auth();
  if (!service) return OFF;
  const typed = text(form, "email");
  const email = AdminEmail.safeParse(typed);
  if (!email.success) return { error: email.error.issues[0]?.message, email: typed };
  const password = text(form, "password");
  if (!password) return { error: "Enter your password.", email: typed };
  const robot = await human(form, "admin-login");
  if (robot) return { error: robot, email: typed };
  if (!(await allowLoginAttempt(`admin:${email.data}`, clientIp(await headers()))))
    return { error: "Too many tries from here. Wait 15 minutes, then try again.", email: typed };

  const result = await service.password(email.data, password.slice(0, 128));
  if (!result.ok)
    return result.reason === "paused"
      ? { pausedUntil: result.until, email: typed }
      : { error: "That email and password don't match. Check both and try again.", email: typed };
  const device = result.purpose === "code" ? await deviceToken() : null;
  const known = device ? await service.knownBrowser(result.challengeToken, device) : null;
  if (known) {
    await openSession(known.sessionToken, known.expiresAt);
    redirect("/admin");
  }
  await rememberStep(result.challengeToken);
  redirect(result.purpose === "setup" ? "/admin/setup" : "/admin/code");
}

export async function codeAction(_prev: AccessState, form: FormData): Promise<AccessState> {
  const service = auth();
  const token = await stepToken();
  if (!service || !token) return { expired: true };
  const backup = form.has("backup");
  const app = AdminCode.safeParse(text(form, "code"));
  if (!backup && !app.success) return { error: "Type all 6 digits from your app." };
  if (backup && text(form, "backup").trim().length < 8) return { error: "Type a full backup code, such as 7KQ2-M9TD." };
  const robot = await human(form, "admin-code");
  if (robot) return { error: robot };

  const result = await service.code(
    token,
    backup ? { backup: text(form, "backup").slice(0, 40) } : { app: app.success ? app.data : "" },
    form.get("remember") === "on",
  );
  if (!result.ok) {
    if (result.reason === "paused") return { pausedUntil: result.until };
    if (result.reason === "expired") return { expired: true };
    if (result.reason === "used") return { error: "That code was already used. Wait for the next one in your app." };
    return {
      error: backup
        ? "That backup code doesn't work. Each one works once, so try another."
        : "That code isn't right. Check your app and try again.",
    };
  }
  await openSession(result.sessionToken, result.expiresAt);
  if (result.device) await rememberDevice(result.device);
  redirect("/admin");
}

/** Turns two-step sign-in on. The backup codes come back once, in this answer, and are never shown again. */
export async function setupAction(_prev: SetupState, form: FormData): Promise<SetupState> {
  const service = auth();
  const token = await stepToken();
  if (!service || !token) return { expired: true };
  const code = AdminCode.safeParse(text(form, "code"));
  if (!code.success) return { error: "Type all 6 digits from your app." };
  const robot = await human(form, "admin-setup");
  if (robot) return { error: robot };
  const result = await service.finishSetup(token, code.data);
  if (!result.ok)
    return result.reason === "expired"
      ? { expired: true }
      : { error: "That code isn't right. Check that your phone's clock is set automatically, then try the next code." };
  await openSession(result.sessionToken, result.expiresAt);
  return { backupCodes: result.backupCodes };
}

async function choosePassword(kind: "invite" | "reset", form: FormData): Promise<AccessState | { token: string }> {
  const service = auth();
  if (!service) return OFF;
  const password = AdminPassword.safeParse(text(form, "password"));
  if (!password.success)
    return { error: password.error.issues[0]?.message ?? `Use at least ${ADMIN_PASSWORD_MIN} characters.` };
  if (password.data !== text(form, "again")) return { error: "The two passwords don't match." };
  const robot = await human(form, kind === "invite" ? "admin-invite" : "admin-reset");
  if (robot) return { error: robot };
  const admin = await service.choosePassword(text(form, "token"), kind, password.data);
  if (!admin) return { expired: true };
  if (kind === "reset") return { token: "" };
  // Straight on to the authenticator app: they have just proved who they are.
  const next = await service.password(admin.email, password.data);
  return { token: next.ok ? next.challengeToken : "" };
}

export async function acceptInviteAction(_prev: AccessState, form: FormData): Promise<AccessState> {
  const result = await choosePassword("invite", form);
  if (!("token" in result)) return result;
  if (!result.token) redirect("/admin/login");
  await rememberStep(result.token);
  redirect("/admin/setup");
}

export async function resetPasswordAction(_prev: AccessState, form: FormData): Promise<AccessState> {
  const result = await choosePassword("reset", form);
  if (!("token" in result)) return result;
  redirect("/admin/login?reset=1");
}

export type ForgotState = { error?: string; sent?: boolean; email?: string };

export async function forgotAction(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const service = auth();
  if (!service) return { error: OFF.error };
  const typed = text(form, "email");
  const email = AdminEmail.safeParse(typed);
  if (!email.success) return { error: email.error.issues[0]?.message, email: typed };
  const robot = await human(form, "admin-forgot");
  if (robot) return { error: robot, email: typed };
  // The same answer whether or not the email is an admin's, and sent before any of the work, so timing says nothing.
  if (await allowResetRequest(`admin:${email.data}`, clientIp(await headers())))
    after(() => service.forgot(email.data));
  return { sent: true };
}

export async function signOutAdminAction(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}
