"use server";

import { redirect } from "next/navigation";
import type { BuyState } from "@/components/billing/BuyPlans";
import { startCheckout } from "@/lib/billing";
import { requireAccount } from "@/lib/session";

/** Opens Paystack for a talent pass. The account comes from the session, never from the form. */
export async function buyTalentPass(_prev: BuyState, formData: FormData): Promise<BuyState> {
  const { email, account } = await requireAccount();
  const result = await startCheckout({
    email,
    audience: "talent",
    product: formData.get("product"),
    isDemo: account.isDemo,
    returnPath: "/dashboard/billing",
  });
  if (!result.ok) return { error: result.message };
  redirect(result.url);
}
