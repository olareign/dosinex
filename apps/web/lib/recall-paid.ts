import "server-only";
import { passName } from "@dosinex/recall";
import type { PassSold } from "@dosinex/recall/admin";
import { formatNaira } from "@/content/billing";
import { formatWhen } from "./dates";
import { EmailError, sendEmail } from "./email";
import { paidNoticeEmail } from "./email-templates";
import { env, publicSiteUrl } from "./env";
import { adminAccounts } from "./store";
import { fromRecall, recallAdmin } from "./recall-admin";

/* Recall passes are kept by Recall. Paystack's messages and the emails to the Owners go through here. */

const US = { email: "payments@dosinex.com" };

/** False when Recall has no answer yet, so Paystack should send its message again. */
export async function settleRecallPass(reference: string): Promise<boolean> {
  const said = await fromRecall(recallAdmin(US).checkPayment(reference));
  if ("problem" in said) {
    console.error("[recall] could not settle a pass:", said.problem.message);
    // Recall does not know it, and asking again will not change that.
    return said.problem.status === 404 || said.problem.status === 400;
  }
  if (said.data.state === "pending") return false;
  if (said.data.state === "paid")
    await tellAboutPasses().catch((err: unknown) =>
      console.error("[recall] pass notices failed:", err instanceof Error ? err.message : err),
    );
  return true;
}

/** The daily nudge for Recall to send what is due: reminders that a pass is ending, and anything that did not go out. */
export async function sendRecallEmails(): Promise<number> {
  const { RECALL_API_URL, RECALL_SHARED_SECRET } = env();
  if (!RECALL_API_URL || !RECALL_SHARED_SECRET) return 0;
  return (await recallAdmin(US).sendDue()).sent;
}

/** Tells every Owner about passes they have not heard of. Recall hands each one out once, so nobody is told twice. */
export async function tellAboutPasses(): Promise<number> {
  const { RECALL_API_URL, RECALL_SHARED_SECRET } = env();
  if (!RECALL_API_URL || !RECALL_SHARED_SECRET) return 0;
  const sold: PassSold[] = await recallAdmin(US).untold();
  if (!sold.length) return 0;
  const owners = (await adminAccounts().list()).filter((a) => a.role === "owner" && a.status === "active");
  const link = new URL("/admin/recall/income", publicSiteUrl()).toString();
  let sent = 0;
  for (const s of sold) {
    const email = paidNoticeEmail({
      payer: s.payer,
      product: `Recall, ${passName(s.days)}`,
      amount: formatNaira(s.amountKobo),
      paidAt: formatWhen(s.paidAt),
      reference: s.reference,
      link,
    });
    for (const o of owners) {
      try {
        await sendEmail({ to: o.email, ...email });
        sent++;
      } catch (err) {
        if (!(err instanceof EmailError)) throw err;
        console.error("[recall] a pass notice was refused:", err.message);
      }
    }
  }
  return sent;
}
