"use server";

import { redirect } from "next/navigation";
import type { BuyState } from "@/components/billing/BuyPlans";
import { checkout } from "@/lib/billing-api";
import { requireAccount } from "@/lib/session";

/** Opens Paystack for a talent pass. The account comes from the session, never from the form. */
export async function buyTalentPass(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const { email } = await requireAccount();
  const result = await checkout(email, formData.get("product"));
  if (!result.ok) return { error: result.message };
  redirect(result.url);
}
