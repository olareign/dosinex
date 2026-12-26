"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session";
import { adminAccounts, outgoing } from "@/lib/store";
import type { AdminRecord } from "@/lib/store/admins";
import { sendOne, sendWaiting } from "@/lib/waiting-emails";
import { guarded, INVALID, type AdminResult } from "./guard";

const Id = z.uuid();
const GONE: AdminResult = { ok: false, error: "That email has already gone, or is being sent now." };

const record = (admin: AdminRecord, detail: string, target = "") =>
  adminAccounts().record(
    { id: admin.id, name: admin.name, email: admin.email },
    { action: "emails", detail, target },
    new Date(),
  );

export async function setGmailAction(on: unknown): Promise<AdminResult> {
  await requireAdmin("system.manage");
  const parsed = z.boolean().safeParse(on);
  if (!parsed.success) return INVALID;
  return guarded("system.manage", async (admin) => {
    if (await outgoing().setGmail(parsed.data, new Date()))
      await record(admin, `Switched the Gmail backup ${parsed.data ? "on" : "off"}`);
    return { ok: true, message: `The Gmail backup is ${parsed.data ? "on" : "off"}.` };
  });
}

export async function sendEmailAgainAction(id: unknown): Promise<AdminResult> {
  await requireAdmin("system.manage");
  const parsed = Id.safeParse(id);
  if (!parsed.success) return INVALID;
  return guarded("system.manage", async (admin): Promise<AdminResult> => {
    const done = await sendOne(parsed.data);
    if (!done) return GONE;
    await record(admin, "Sent an email again", done.to);
    if (done.tried === "sent") return { ok: true, message: "Sent." };
    if (done.tried === "waiting") return { ok: true, message: "No room yet. It will go out by itself." };
    return {
      ok: false,
      error:
        done.tried === "failed" ? "It was refused again. Check the address." : "No clear answer, so it may have gone.",
    };
  });
}

export async function removeEmailAction(id: unknown): Promise<AdminResult> {
  await requireAdmin("system.manage");
  const parsed = Id.safeParse(id);
  if (!parsed.success) return INVALID;
  return guarded("system.manage", async (admin): Promise<AdminResult> => {
    const removed = await outgoing().remove(parsed.data, new Date());
    if (!removed) return GONE;
    await record(admin, "Removed an email that had not gone out", removed.to);
    return { ok: true, message: "Removed. It will not be sent." };
  });
}

export async function sendWaitingAction(): Promise<AdminResult> {
  return guarded("system.manage", async (admin): Promise<AdminResult> => {
    await outgoing().hurry(new Date());
    const { sent, left } = await sendWaiting({ forMs: 15_000 });
    await record(admin, `Asked for waiting emails to go out: ${sent} sent, ${left} still waiting`);
    if (sent === 0 && left > 0) return { ok: false, error: "No room yet. They will go out by themselves." };
    return { ok: true, message: left ? `${sent} sent, ${left} still waiting.` : `${sent} sent. Nothing is waiting.` };
  });
}
