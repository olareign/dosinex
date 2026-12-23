"use server";

import { ADMIN_ROLE_LABELS, AdminInvite, AdminRole } from "@dosinex/shared";
import { z } from "zod";
import { auth, requireAdmin } from "@/lib/admin-session";
import { adminAccounts } from "@/lib/store";
import type { AdminRecord, ChangeResult, NewHistory } from "@/lib/store/admins";
import { codeProblem, guarded, INVALID, type AdminResult } from "./guard";

/** Who may run Dosinex. Owner only, and every change asks for a fresh code. */

export type InviteResult =
  | { ok: true; message: string; link?: string }
  | { ok: false; error: string; fields?: Partial<Record<"name" | "email" | "role", string>> };

const OFF = "The admin console is not set up on this server.";

function inviteMessage(r: { emailed: boolean; link?: string }, email: string): InviteResult {
  return r.emailed
    ? { ok: true, message: `Invitation sent to ${email}. The link works for 24 hours.` }
    : {
        ok: true,
        message: "The invitation is ready but the email could not be sent. Send them this link yourself:",
        link: r.link,
      };
}

export async function inviteAdminAction(input: unknown, code: unknown): Promise<InviteResult> {
  await requireAdmin("team.manage");
  const parsed = AdminInvite.safeParse(input);
  if (!parsed.success) {
    const fields: Partial<Record<string, string>> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return { ok: false, error: "Check the fields marked below.", fields };
  }
  return guarded("team.manage", async (admin): Promise<InviteResult> => {
    const taken = "Someone with that email already has an admin account.";
    if (await adminAccounts().byEmail(parsed.data.email)) return { ok: false, error: taken, fields: { email: taken } };
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    const result = await auth()?.invite(parsed.data, admin);
    if (!result) return { ok: false, error: OFF };
    return result.ok ? inviteMessage(result, parsed.data.email) : { ok: false, error: taken, fields: { email: taken } };
  });
}

export async function inviteAgainAction(id: unknown, code: unknown): Promise<InviteResult> {
  return withPerson(id, code, async (person, admin) => {
    const result = await auth()?.inviteAgain(person.id, admin);
    if (!result) return { ok: false, error: OFF };
    return result.ok
      ? inviteMessage(result, person.email)
      : { ok: false, error: `${person.name} has already set up their account.` };
  });
}

export async function setRoleAction(id: unknown, role: unknown, code: unknown): Promise<AdminResult> {
  await requireAdmin("team.manage");
  const parsed = AdminRole.safeParse(role);
  if (!parsed.success) return INVALID;
  const label = ADMIN_ROLE_LABELS[parsed.data];
  return withPerson(id, code, async (person, admin) => {
    if (person.role === parsed.data) return { ok: false, error: `${person.name} is already ${label}.` };
    const from = ADMIN_ROLE_LABELS[person.role];
    return said(
      await adminAccounts().setRole(
        person.id,
        parsed.data,
        admin,
        entry(person, "role", `from ${from} to ${label}`, "Changed"),
        new Date(),
      ),
      `${person.name} is now ${label}.`,
    );
  });
}

export async function disableAdminAction(id: unknown, code: unknown): Promise<AdminResult> {
  return withPerson(id, code, async (person, admin) =>
    said(
      await adminAccounts().disable(
        person.id,
        admin,
        entry(person, "disable", "off and signed them out", "Turned"),
        new Date(),
      ),
      `${person.name} is signed out and can no longer get in.`,
    ),
  );
}

export async function enableAdminAction(id: unknown, code: unknown): Promise<AdminResult> {
  return withPerson(id, code, async (person, admin) =>
    said(
      await adminAccounts().enable(person.id, admin, entry(person, "enable", "back on", "Turned"), new Date()),
      person.activatedAt ? `${person.name} can sign in again.` : `${person.name} is back. Send them a new invitation.`,
    ),
  );
}

export async function resetTwoStepAction(id: unknown, code: unknown): Promise<AdminResult> {
  return withPerson(id, code, async (person, admin) =>
    said(
      await adminAccounts().resetTwoStep(
        person.id,
        admin,
        { action: "two_step", detail: `Reset two-step sign-in for ${person.name}`, target: person.email },
        new Date(),
      ),
      `Done. ${person.name} will set up their authenticator app at the next sign-in.`,
    ),
  );
}

// ── Shared by the actions above ─────────────────────────────────────────────

const entry = (person: AdminRecord, action: string, what: string, verb: string): NewHistory => ({
  action,
  detail: `${verb} ${person.name}${action === "role" ? "" : "'s admin account"} ${what}`,
  target: person.email,
});

function said(result: ChangeResult, message: string): AdminResult {
  if (result === "ok") return { ok: true, message };
  if (result === "last_owner")
    return { ok: false, error: "Dosinex needs at least one active Owner. Add another first." };
  return { ok: false, error: "Nothing to change. Refresh the page to see where things stand." };
}

/**
 * Finds the person, refuses changes to your own account (another Owner has to, so nobody weakens their own sign-in or
 * locks themselves out by accident), and only then spends the code.
 */
async function withPerson<R extends AdminResult | InviteResult>(
  id: unknown,
  code: unknown,
  run: (person: AdminRecord, admin: AdminRecord) => Promise<R>,
): Promise<R | { ok: false; error: string }> {
  await requireAdmin("team.manage");
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "That person is not on the team." };
  return guarded("team.manage", async (admin): Promise<R | { ok: false; error: string }> => {
    const person = await adminAccounts().get(parsed.data);
    if (!person) return { ok: false, error: "That person is not on the team." };
    if (person.id === admin.id) return { ok: false, error: "Ask another Owner to change your own account." };
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    return run(person, admin);
  });
}
