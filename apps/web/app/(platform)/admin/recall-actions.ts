"use server";

import {
  AccessInput,
  GivePassInput,
  describeRecallChanges,
  InviteInput,
  PersonId,
  RecallSettings,
  type RecallPersonDetail,
  ANSWER_CHOICE,
  type TriedAnswer,
  TryAnswerInput,
} from "@dosinex/recall/admin";
import { passDays, passTier, SettleInput } from "@dosinex/recall";
import type { AdminCapability } from "@dosinex/shared";
import { z } from "zod";
import { recallAdmin, RecallProblem } from "@/lib/recall-admin";
import { adminAccounts } from "@/lib/store";
import type { AdminRecord } from "@/lib/store/admins";
import { codeProblem, guarded, INVALID, type AdminResult } from "./guard";

/*
 * What admins change in Recall. Dosinex checks the role here, Recall makes the change, and it goes into the one admin
 * history both products share.
 */

type Api = ReturnType<typeof recallAdmin>;
type Done = { message: string; detail?: string; target?: string };

function change(capability: AdminCapability, run: (api: Api, admin: AdminRecord) => Promise<Done | string>) {
  return guarded(capability, async (admin): Promise<AdminResult> => {
    let done: Done | string;
    try {
      done = await run(recallAdmin(admin), admin);
    } catch (err) {
      if (err instanceof RecallProblem) return { ok: false, error: err.message };
      throw err;
    }
    if (typeof done === "string") return { ok: false, error: done };
    if (done.detail)
      await adminAccounts().record(
        { id: admin.id, name: admin.name, email: admin.email },
        { action: "recall", detail: done.detail, target: done.target ?? "Recall" },
        new Date(),
      );
    return { ok: true, message: done.message };
  });
}
const called = (p: Pick<RecallPersonDetail, "name" | "email">) => p.name || p.email;

export async function inviteToRecallAction(email: unknown): Promise<AdminResult> {
  const input = InviteInput.safeParse({ email });
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? INVALID.error };
  return change("recall.access", async (api) => {
    const p = await api.invite(input.data.email);
    return { message: "Access given.", detail: "Gave access to Recall", target: p.email };
  });
}

export async function recallAccessAction(id: unknown, to: unknown): Promise<AdminResult> {
  const person = PersonId.safeParse(id);
  const input = AccessInput.safeParse({ to });
  if (!person.success || !input.success) return INVALID;
  return change("recall.access", async (api) => {
    const before = await api.person(person.data);
    await api.access(person.data, input.data.to);
    const who = called(before);
    return {
      free: { message: `${who} has access.`, detail: "Gave access to Recall", target: before.email },
      removed: { message: "Access removed.", detail: "Removed access to Recall", target: before.email },
    }[input.data.to];
  });
}

/** A pass of any length for anyone who has opened Recall, whether passes are on sale or not. */
export async function giveRecallPassAction(id: unknown, value: unknown): Promise<AdminResult> {
  const person = PersonId.safeParse(id);
  const input = GivePassInput.safeParse(value);
  if (!person.success || !input.success) return INVALID;
  return change("recall.access", async (api) => {
    const p = await api.givePass(person.data, input.data);
    const { days, lasts, liveHours, practices, note } = input.data;
    const tier = passTier(days);
    return {
      message: `${tier} pass given.`,
      detail: `Gave a ${tier} Recall pass (${passDays(lasts)}, ${liveHours} live hours, ${practices} practices)${note ? `: ${note}` : ""}`,
      target: p.email,
    };
  });
}

/** Only a pass an admin gave. One that was paid for runs to its end. */
export async function endRecallPassAction(id: unknown, pass: unknown): Promise<AdminResult> {
  const person = PersonId.safeParse(id);
  const which = PersonId.safeParse(pass);
  if (!person.success || !which.success) return INVALID;
  return change("recall.access", async (api) => {
    const p = await api.endPass(person.data, which.data);
    return { message: "The pass has ended.", detail: "Ended a Recall pass an admin gave", target: p.email };
  });
}

export async function recallSignOutAction(id: unknown): Promise<AdminResult> {
  const person = PersonId.safeParse(id);
  if (!person.success) return INVALID;
  return change("recall.help", async (api) => {
    const p = await api.person(person.data);
    const { ended } = await api.signOut(person.data);
    if (!ended) return { message: "They were not signed in anywhere." };
    return { message: "Signed out everywhere.", detail: "Signed out of Recall everywhere", target: p.email };
  });
}

export async function recallRefillAction(id: unknown): Promise<AdminResult> {
  const person = PersonId.safeParse(id);
  if (!person.success) return INVALID;
  return change("recall.help", async (api) => {
    const p = await api.refill(person.data);
    return { message: "Today’s amount is back.", detail: "Gave back today’s Recall allowance", target: p.email };
  });
}

/** For when someone asks for their videos to be removed, or storage has to be freed. It cannot be undone. */
export async function recallClearVideosAction(id: unknown): Promise<AdminResult> {
  const person = PersonId.safeParse(id);
  if (!person.success) return INVALID;
  return change("recall.access", async (api) => {
    const p = await api.clearVideos(person.data);
    return {
      message: "Their online videos are deleted.",
      detail: "Deleted someone’s online Recall videos",
      target: p.email,
    };
  });
}

/** Sends an email that did not go out again. */
export async function sendRecallEmailAction(id: unknown): Promise<AdminResult> {
  const email = PersonId.safeParse(id);
  if (!email.success) return INVALID;
  return change("recall.help", async (api) => {
    const { state } = await api.sendAgain(email.data);
    if (state === "failed") return "It did not go out this time either. Reload the page to see why.";
    return {
      message: state === "sent" ? "Sent." : "No answer yet. Recall keeps trying by itself.",
      detail: "Sent a Recall email again",
      target: email.data,
    };
  });
}

/** Ends one person's share of a pass. What they did not use goes back to the owner. */
export async function stopRecallShareAction(id: unknown): Promise<AdminResult> {
  const share = PersonId.safeParse(id);
  if (!share.success) return INVALID;
  return change("recall.help", async (api) => {
    const { owner, guest } = await api.stopShare(share.data);
    return { message: "Stopped.", detail: `Stopped a shared pass (${guest})`, target: owner };
  });
}

/** One switch, from the page it belongs to. The rest of the settings stay as they are. */
export async function shareEmailsAction(on: unknown, code: unknown): Promise<AdminResult> {
  const to = z.boolean().safeParse(on);
  if (!to.success) return INVALID;
  return change("recall.manage", async (api, admin) => {
    const { settings, version } = await api.settings();
    const next = { ...settings, features: { ...settings.features, shareEmails: to.data } };
    const changes = describeRecallChanges(settings, next);
    if (!changes.length) return { message: "Saved." };
    const problem = await codeProblem(admin, code);
    if (problem) return problem;
    await api.saveSettings(next, version);
    return { message: "Saved.", detail: `Changed Recall: ${changes.join("; ")}` };
  });
}

/** Asks Paystack again about a pass that is still open. */
export async function checkPassAction(reference: unknown): Promise<AdminResult> {
  const input = SettleInput.safeParse({ reference });
  if (!input.success) return INVALID;
  return change("payments.check", async (api) => {
    const { state } = await api.checkPayment(input.data.reference);
    return {
      message: {
        paid: "It was paid. The pass has started.",
        failed: "It was not completed.",
        review: "The amount paid does not match the price. Look it up in Paystack.",
        pending: "Paystack has no answer yet.",
      }[state],
      detail: "Checked a Recall payment with Paystack",
      target: input.data.reference,
    };
  });
}

/** Prices, limits, features and the monthly Claude limit. Owner only, with a fresh code. */
export async function saveRecallSettingsAction(value: unknown, version: unknown, code: unknown): Promise<AdminResult> {
  const settings = RecallSettings.safeParse(value);
  const seen = z.number().int().min(0).safeParse(version);
  if (!settings.success || !seen.success) return INVALID;
  return change("recall.manage", async (api, admin) => {
    const now = await api.settings();
    if (now.version !== seen.data)
      return "Someone else saved while you were editing. Reload the page and make your change again.";
    const changes = describeRecallChanges(now.settings, settings.data);
    if (!changes.length) return "Nothing has changed.";
    const problem = await codeProblem(admin, code);
    if (problem) return problem;
    await api.saveSettings(settings.data, seen.data);
    return { message: "Saved. It applies now.", detail: `Changed Recall: ${changes.join("; ")}` };
  });
}

/** Asks the AI of one choice a question. Changes nothing for people on calls, but costs a little, so it is recorded. */
export async function tryRecallAnswerAction(
  value: unknown,
): Promise<{ ok: true; tried: TriedAnswer } | { ok: false; error: string }> {
  const input = TryAnswerInput.safeParse(value);
  if (!input.success) return { ok: false, error: input.error.issues[0]?.message ?? INVALID.error };
  let tried: TriedAnswer | undefined;
  const done = await change("recall.manage", async (api) => {
    tried = await api.tryAnswer(input.data);
    return { message: "", detail: `Tried an AI for live answers: ${ANSWER_CHOICE[input.data.choice].label}` };
  });
  return done.ok && tried ? { ok: true, tried } : { ok: false, error: done.ok ? INVALID.error : done.error };
}
