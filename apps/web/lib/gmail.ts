import "server-only";
import { createTransport } from "nodemailer";
import type { Email } from "./email";
import { env } from "./env";

/* The backup sender: Gmail, with an app password. Used only when Resend's limit is reached. */

/** Why an email did not go. `no_answer` is the only one where it may have gone after all. */
export type GmailReason = "limit" | "gmail_login" | "refused" | "no_answer";
export class GmailError extends Error {
  constructor(
    readonly reason: GmailReason,
    message: string,
  ) {
    super(message);
    this.name = "GmailError";
  }
}

export type GmailSetup = { state: "missing" } | { state: "wrong" } | { state: "ready"; user: string; pass: string };

/** Google shows an app password as four groups of four letters. Anything else is a mistake, such as the normal password. */
export function gmailSetup(): GmailSetup {
  const { GMAIL_USER, GMAIL_APP_PASSWORD } = env();
  if (!GMAIL_USER && !GMAIL_APP_PASSWORD) return { state: "missing" };
  const user = GMAIL_USER?.trim() ?? "";
  const pass = GMAIL_APP_PASSWORD?.replace(/\s/g, "") ?? "";
  if (!/^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$/.test(user) || !/^[a-z]{16}$/i.test(pass)) return { state: "wrong" };
  return { state: "ready", user, pass };
}

type SmtpError = { code?: string; responseCode?: number; response?: string };

/**
 * What a problem means. Only Gmail's own answer says an email was not taken: the library reports a dropped connection the
 * same way before and after Gmail has the email. `handedOver` is false while only signing in. Exported for tests.
 */
export function gmailReason(err: SmtpError, handedOver: boolean): GmailReason {
  if (err.code === "EAUTH" || err.responseCode === 535 || err.responseCode === 534) return "gmail_login";
  if (err.responseCode) {
    // 5.4.5 is Gmail's "daily sending limit"; every 4xx is "not now".
    return err.responseCode < 500 || /5\.4\.5|limit exceeded/i.test(err.response ?? "") ? "limit" : "refused";
  }
  if (!handedOver) return "limit";
  return ["EENVELOPE", "EMESSAGE"].includes(err.code ?? "") ? "refused" : "no_answer";
}

const nameIn = (from: string) => /^\s*"?([^"<]+?)"?\s*</.exec(from)?.[1] ?? "Dosinex";

export async function sendByGmail(email: Email): Promise<void> {
  const setup = gmailSetup();
  if (setup.state !== "ready") throw new GmailError("limit", "The Gmail backup is not set up");
  const { RESEND_FROM, SUPPORT_EMAIL } = env();
  const mail = createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: setup.user, pass: setup.pass },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  let handedOver = false;
  try {
    await mail.verify();
    handedOver = true;
    await mail.sendMail({
      from: { name: nameIn(RESEND_FROM), address: setup.user },
      to: { name: "", address: email.to },
      replyTo: email.replyTo ?? SUPPORT_EMAIL,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
  } catch (err) {
    const e = err as SmtpError;
    const reason = gmailReason(e, handedOver);
    // Gmail's own words can hold the address, so only the code is kept.
    throw new GmailError(reason, `Gmail did not take the email (${e.responseCode ?? e.code ?? "no answer"})`);
  } finally {
    mail.close();
  }
}
