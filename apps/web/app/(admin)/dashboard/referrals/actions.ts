"use server";

import { claimReferral, ReferralCode, setReferralCode } from "@dosinex/shared";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { CLAIM_MESSAGES, referralRules } from "@/lib/referrals";
import { requireAccount } from "@/lib/session";

export type CodeState = { value?: string; error?: string; saved?: boolean };

const OFF = CLAIM_MESSAGES.off;

export async function saveCodeAction(_prev: CodeState, form: FormData): Promise<CodeState> {
  const { email } = await requireAccount();
  const value = String(form.get("code") ?? "");
  if (!(await referralRules())) return { value, error: OFF };
  const code = ReferralCode.safeParse(value);
  if (!code.success) return { value, error: code.error.issues[0]!.message };
  const result = await setReferralCode(db(), email, code.data, new Date());
  if (result === "taken") return { value, error: "That code is taken. Try another." };
  if (result === "in_use") return { value, error: "People have joined with your code, so it can't change now." };
  revalidatePath("/dashboard", "layout");
  return { saved: true };
}

export async function claimAction(_prev: CodeState, form: FormData): Promise<CodeState> {
  const { email, account } = await requireAccount();
  const value = String(form.get("code") ?? "");
  if (account.isDemo) return { value, error: "This is a demo account, so it can't be referred." };
  const code = ReferralCode.safeParse(value);
  if (!code.success) return { value, error: value.trim() ? CLAIM_MESSAGES.unknown_code : "Enter their code." };
  const result = await claimReferral(db(), email, code.data, new Date());
  if (result !== "claimed") return { value, error: CLAIM_MESSAGES[result] };
  // No revalidate: a refresh would take the pop-up away before it can say thank you.
  return { saved: true };
}
