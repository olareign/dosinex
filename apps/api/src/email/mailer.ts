import { Inject, Injectable } from "@nestjs/common";
import { AppConfig, type Env } from "../config/app-config.js";

export type Email = { to: string; subject: string; text: string; html: string };

/** The one way the API sends email. `off` sends nothing (and says so), `console` prints, `resend` delivers. */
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
}

export function createMailer(
  env: Pick<Env, "EMAIL_TYPE" | "RESEND_API_KEY" | "RESEND_FROM">,
  fetchFn: typeof fetch = fetch,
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
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: env.RESEND_FROM,
          to: email.to,
          subject: email.subject,
          text: email.text,
          html: email.html,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new MailError(`Resend responded ${res.status}`, res.status);
      return "sent";
    },
  };
}

@Injectable()
export class MailerService implements Mailer {
  private readonly mailer: Mailer;
  constructor(@Inject(AppConfig) config: AppConfig) {
    this.mailer = createMailer(config.env);
  }
  send(email: Email) {
    return this.mailer.send(email);
  }
}
