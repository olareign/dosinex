import "server-only";
import { countSent, keepForLater, type MailVia } from "@dosinex/shared/outgoing";
import { db } from "./db";
import { env, usesConsoleMail } from "./env";
import { GmailError, sendByGmail } from "./gmail";
import { outgoing } from "./store/outgoing";

/** The email was refused, so nothing went out. Any other error means nobody knows. */
export class EmailError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  /** No use later, such as a reset link that stops working within the hour. It is refused instead of waiting. */
  nowOnly?: boolean;
};

/** Neither service can take an email at the moment. */
export type Full = { full: "limit" | "gmail_login" };

/**
 * Sends an email. When Resend's limit is reached Gmail takes over, and when Gmail cannot either the email waits in the
 * database and goes out by itself later. In development without a key it is printed to the server log instead.
 */
export async function sendEmail(email: Email): Promise<"sent" | "waiting"> {
  if (usesConsoleMail()) {
    console.info(
      `\n[email] To: ${email.to}\nSubject: ${email.subject}\nReply-To: ${email.replyTo ?? "-"}\n\n${email.text}\n`,
    );
    return "sent";
  }
  const result = await deliver(email);
  if ("via" in result) return "sent";
  const { INTERNAL_API_SECRET } = env();
  if (!email.nowOnly && INTERNAL_API_SECRET) {
    try {
      await keepForLater(db(), INTERNAL_API_SECRET, email, { nextAt: new Date(), why: result.full });
      return "waiting";
    } catch (err) {
      console.error("[email] could not keep an email for later:", err instanceof Error ? err.message : err);
    }
  }
  throw new EmailError("The email limit is reached", 429);
}

/** One try: Resend, then Gmail when Resend says its limit is reached. `key` lets Resend spot a repeat. */
export async function deliver(email: Email, key?: string): Promise<{ via: MailVia } | Full> {
  try {
    await sendByResend(email, key);
    await countSent(db(), "resend");
    return { via: "resend" };
  } catch (err) {
    if (!(err instanceof EmailError) || err.status !== 429) throw err;
  }
  // If the switch cannot be read, the backup is used: better a sent email than a missing one.
  if (
    !(await outgoing()
      .gmailOn()
      .catch(() => true))
  )
    return { full: "limit" };
  try {
    await sendByGmail(email);
  } catch (err) {
    if (!(err instanceof GmailError)) throw err;
    if (err.reason === "limit" || err.reason === "gmail_login") return { full: err.reason };
    if (err.reason === "refused") throw new EmailError(err.message, 422);
    throw err;
  }
  await countSent(db(), "gmail");
  return { via: "gmail" };
}

async function sendByResend(email: Email, key?: string): Promise<void> {
  const { AUTH_RESEND_KEY, RESEND_FROM } = env();
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${AUTH_RESEND_KEY}`,
      "Content-Type": "application/json",
      ...(key && { "Idempotency-Key": key }),
    },
    body: JSON.stringify({
      from: RESEND_FROM,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.replyTo && { reply_to: email.replyTo }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new EmailError(`Resend responded ${res.status}: ${await resendReason(res)}`, res.status);
}

/**
 * Resend's own explanation (e.g. "The example.com domain is not verified"), so a 403 is diagnosable
 * from the logs. It describes the request, never the key.
 */
async function resendReason(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (typeof body === "object" && body !== null && "message" in body && typeof body.message === "string") {
      return body.message.slice(0, 300);
    }
  } catch {
    // non-JSON body
  }
  return res.statusText || "no details";
}
