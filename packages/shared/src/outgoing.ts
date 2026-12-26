import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import type { Db } from "./db.js";
import { signServiceToken, verifyServiceToken } from "./service-token.js";

/*
 * Emails waiting to go out. The web app and the API both put an email here when the daily limit is reached; only the
 * web app sends them. The words are encrypted (AES-256-GCM) with a key made from INTERNAL_API_SECRET, which both have.
 */

export type MailVia = "resend" | "gmail";
export type OutgoingBody = { text: string; html: string; replyTo?: string };
export type NewOutgoing = OutgoingBody & {
  to: string;
  subject: string;
  /** Names this email. The same name twice is one email. */
  key?: string;
};

const keyFrom = (secret: string) => {
  if (secret.length < 32) throw new Error("INTERNAL_API_SECRET must be at least 32 characters");
  return Buffer.from(hkdfSync("sha256", secret, "dosinex-email", "waiting-email", 32));
};

/** The email's id is bound in, so the words of one row cannot be moved to another. */
function seal(secret: string, id: string, body: OutgoingBody): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret), iv).setAAD(Buffer.from(id));
  const data = Buffer.concat([cipher.update(JSON.stringify(body), "utf8"), cipher.final()]);
  return ["v1", ...[iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url"))].join(".");
}

/** Throws when the value was changed, moved, or written with a different secret. */
export function openOutgoing(secret: string, id: string, sealed: string): OutgoingBody {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unreadable email");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret), Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(id))
    .setAuthTag(Buffer.from(tag, "base64url"));
  const plain = Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]);
  return JSON.parse(plain.toString("utf8")) as OutgoingBody;
}

/** Keeps an email to be sent later. Asking again only starts over when the last try failed or was removed. */
export async function keepForLater(
  db: Db,
  secret: string,
  { to, subject, key, text, html, replyTo }: NewOutgoing,
  { nextAt, why }: { nextAt: Date; why: "limit" | "gmail_login" },
): Promise<void> {
  const id = randomUUID();
  await db.query(
    `insert into outgoing_emails (id, email_key, to_email, subject, body, why, next_at)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (email_key) do update
       set id = excluded.id, to_email = excluded.to_email, subject = excluded.subject, body = excluded.body,
           state = 'waiting', via = null, why = excluded.why, tries = 0, created_at = now(), next_at = excluded.next_at,
           claimed_at = null, done_at = null
       where outgoing_emails.state in ('failed', 'removed')`,
    [id, key ?? null, to, subject.slice(0, 500), seal(secret, id, { text, html, replyTo }), why, nextAt.toISOString()],
  );
}

/** Adds one to the day's figure. The email has gone, so a problem here is only logged. */
export async function countSent(db: Db, via: MailVia, now = new Date()): Promise<void> {
  try {
    await db.query(
      `insert into email_counts (day, via, sent) values ($1::date, $2, 1)
       on conflict (day, via) do update set sent = email_counts.sent + 1`,
      [now.toISOString().slice(0, 10), via],
    );
  } catch (err) {
    console.error("[email] could not count an email:", err instanceof Error ? err.message : err);
  }
}

/** How the API asks the web app to send what is waiting. Not an email address, so no person's token can pass for it. */
const SENDER = "send-waiting-emails";
export const SEND_WAITING_PATH = "/api/mail/send-waiting";
export const signSendWaiting = (secret: string, now?: Date) => signServiceToken(SENDER, secret, now);
export const isSendWaiting = (token: unknown, secret: string, now?: Date) =>
  verifyServiceToken(token, secret, now)?.sub === SENDER;
