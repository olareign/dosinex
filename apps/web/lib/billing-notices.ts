import "server-only";
import { readSettings, type EmailContent } from "@dosinex/shared";
import { formatNaira, PRODUCTS } from "@/content/billing";
import { formatWhen } from "./dates";
import { db } from "./db";
import { EmailError, sendEmail } from "./email";
import { paidNoticeEmail, planEndingEmail } from "./email-templates";
import { publicSiteUrl } from "./env";
import { billingNotices } from "./store";
import type { PaidNotice, PlanEnding } from "./store/billing-notices";

async function send(notice: PaidNotice | PlanEnding, email: EmailContent): Promise<boolean> {
  try {
    await sendEmail({ to: notice.to, ...email });
    return true;
  } catch (err) {
    console.error("[billing] notice failed:", err instanceof Error ? err.message : err);
    // A clear refusal can be tried again. Without an answer it may have gone out, so it is not sent twice.
    if (err instanceof EmailError) await billingNotices().release(notice);
    return false;
  }
}
const count = (sent: boolean[]) => sent.filter(Boolean).length;

/** Tells every Owner about payments they have not heard of yet. Runs after a payment, and once a day as a catch-up. */
export async function sendPaidNotices(now = new Date()): Promise<number> {
  const link = new URL("/admin/payments", publicSiteUrl()).toString();
  const sent: boolean[] = [];
  for (const n of await billingNotices().claimPaid(now)) {
    const email = paidNoticeEmail({
      payer: n.payer,
      product: PRODUCTS[n.product].name,
      amount: formatNaira(n.amountKobo),
      paidAt: formatWhen(n.paidAt),
      reference: n.ref,
      link,
    });
    sent.push(await send(n, email));
  }
  return count(sent);
}

/** Reminds people whose plan or trial is about to end. Quiet while payments are off: they could not renew. */
export async function sendPlanReminders(now = new Date()): Promise<number> {
  if (!(await readSettings(db())).settings.features.payments) return 0;
  const sent: boolean[] = [];
  for (const n of await billingNotices().claimEnding(now)) {
    const path = n.audience === "talent" ? "/dashboard/billing" : "/recruit/billing";
    const email = planEndingEmail({
      name: n.name,
      plan: n.trial ? "free trial" : n.audience === "talent" ? "Pro plan" : "Recruiter plan",
      trial: n.trial,
      until: formatWhen(n.until),
      link: new URL(path, publicSiteUrl()).toString(),
    });
    sent.push(await send(n, email));
  }
  return count(sent);
}
