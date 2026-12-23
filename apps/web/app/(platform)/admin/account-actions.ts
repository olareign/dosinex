"use server";

import { AdminCode, AdminPassword } from "@dosinex/shared";
import { hashToken } from "@/lib/admin-auth/secrets";
import { auth, requireAdmin, sessionToken } from "@/lib/admin-session";

/** The signed-in admin's own account. Every role has one, so these need a session but no capability. */

export type PasswordState = {
  done?: boolean;
  error?: string;
  fields?: Partial<Record<"current" | "next" | "again" | "code", string>>;
};

export async function changePasswordAction(_prev: PasswordState, form: FormData): Promise<PasswordState> {
  const admin = await requireAdmin();
  const service = auth();
  const token = await sessionToken();
  if (!service || !token) return { error: "The admin console is not set up on this server." };

  const text = (name: string) => String(form.get(name) ?? "");
  const current = text("current");
  const next = AdminPassword.safeParse(text("next"));
  const code = AdminCode.safeParse(text("code"));
  const fields: NonNullable<PasswordState["fields"]> = {};
  if (!current) fields.current = "Enter your current password.";
  if (!next.success) fields.next = next.error.issues[0]?.message;
  else if (next.data === current) fields.next = "Choose a password you are not using now.";
  if (next.success && text("again") !== next.data) fields.again = "The two new passwords don't match.";
  if (!code.success) fields.code = "Type all 6 digits from your app.";
  if (Object.keys(fields).length || !next.success || !code.success)
    return { error: "Check the fields marked below.", fields };

  const result = await service.changePassword(admin, {
    current: current.slice(0, 128),
    next: next.data,
    code: code.data,
    keepSessionHash: hashToken(token),
  });
  if (result.ok) return { done: true };
  if (result.reason === "password")
    return { error: "Check the fields marked below.", fields: { current: "That isn't your current password." } };
  if (result.reason === "paused") return { error: "Too many wrong tries. Wait 15 minutes, then try again." };
  const problem =
    result.reason === "used"
      ? "That code was already used. Wait for the next one in your app."
      : "That code isn't right. Check your app and try again.";
  return { error: "Check the fields marked below.", fields: { code: problem } };
}
