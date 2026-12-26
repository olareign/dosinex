import { Inject, Injectable } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { countSent, keepForLater } from "@dosinex/shared/outgoing";
import { AppConfig, type Env } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { askToSend } from "./send-waiting.js";

export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** The same key within a day is one email to Resend, however often it is asked. So a try with no answer can be repeated. */
  key?: string;
};

/**
 * The one way the API sends email. `off` sends nothing (and says so), `console` prints, `resend` delivers. When Resend's
 * limit is reached the email is kept for the web app to send, which counts as sent: it will not be lost.
 */
export interface Mailer {
  send(email: Email): Promise<"sent" | "off">;
}

export class MailError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
  /** Resend said no, so nothing went out. Anything else means nobody knows. */
  get refused(): boolean {
    return this.status >= 400 && this.status < 500 && ![408, 409, 429].includes(this.status);
  }
}

type After = {
  /** Resend took it. */
  sent?: () => Promise<void>;
  /** Resend's limit is reached: keep the email for later. */
  full?: (email: Email) => Promise<void>;
};

export function createMailer(
  env: Pick<Env, "EMAIL_TYPE" | "RESEND_API_KEY" | "RESEND_FROM">,
  fetchFn: typeof fetch = fetch,
  after: After = {},
): Mailer {
  return {
    async send(email) {
      if (env.EMAIL_TYPE === "off") return "off";
      if (env.EMAIL_TYPE === "console") {
        console.info(`[email] To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
        return "sent";
      }
      const res = await fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
          ...(email.key && { "Idempotency-Key": email.key }),
        },
        body: JSON.stringify({
          from: env.RESEND_FROM,
          to: email.to,
          subject: email.subject,
          text: email.text,
          html: email.html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      // This key already went out with slightly different words: the person has their email.
      if (res.status === 409 && email.key && (await errorName(res)) === "invalid_idempotent_request") return "sent";
      if (res.status === 429 && after.full) {
        try {
          await after.full(email);
          return "sent";
        } catch (err) {
          console.error("[email] could not keep an email for later:", err instanceof Error ? err.message : err);
        }
      }
      if (!res.ok) throw new MailError(`Resend responded ${res.status}`, res.status);
      await after.sent?.();
      return "sent";
    },
  };
}

async function errorName(res: Response): Promise<unknown> {
  const body = (await res.json().catch(() => null)) as { name?: unknown } | null;
  return body?.name;
}

@Injectable()
export class MailerService implements Mailer {
  private readonly mailer: Mailer;
  constructor(@Inject(AppConfig) { env }: AppConfig, @Inject(DB) db: Db) {
    this.mailer = createMailer(env, fetch, {
      sent: () => countSent(db, "resend"),
      full: async (email) => {
        await keepForLater(db, env.INTERNAL_API_SECRET, email, { nextAt: new Date(), why: "limit" });
        // Straight away when it can be. The job, or the daily one, picks it up when it cannot.
        void askToSend(env).catch((err: unknown) =>
          console.error(
            "[email] could not ask for waiting emails to be sent:",
            err instanceof Error ? err.message : err,
          ),
        );
      },
    });
  }
  send(email: Email) {
    return this.mailer.send(email);
  }
}
