import { CvFacts, CvList } from "@dosinex/recall";
import type { EmailKind } from "@dosinex/recall/admin";
import { signToken } from "@dosinex/recall/tokens";
import { z } from "zod";

const Pass = z.object({ pass: z.string().nullable() });
const Opened = z.union([
  z.object({ url: z.url({ protocol: /^https$/ }) }),
  z.object({ refused: z.enum(["off", "provider"]) }),
]);
const Said = z.object({
  status: z.enum(["success", "failed", "abandoned", "other"]),
  amountKobo: z.number().int(),
  currency: z.string(),
  reference: z.string(),
  providerId: z.string(),
});
const Sent = z.object({ state: z.enum(["sent", "off", "refused"]) });
/** An email to someone: what it is, and the figures in it. Dosinex writes the words. `id` is taken once. */
export type LetterOut = { id: string; kind: EmailKind | "code"; name: string } & Record<string, unknown>;
export type LetterSaid = z.infer<typeof Sent>["state"];
export type PayOpened = z.infer<typeof Opened>;
export type PaySaid = z.infer<typeof Said>;

/** What Recall may ask Dosinex. It reads, opens accounts, and carries payments and emails: Dosinex holds those keys. */
export interface DosinexPort {
  list(email: string): Promise<CvList>;
  /** null: that CV is not there, or is not theirs. */
  cv(email: string, id: string): Promise<CvFacts | null>;
  /** null: there is no published page with that name. */
  page(email: string, slug: string): Promise<CvFacts | null>;
  /** A one-use pass for the person, or null: that email and password do not go together. */
  signIn(email: string, input: { password: string; state: string }): Promise<string | null>;
  /**
   * A one-use pass for a new account, or for one that exists when the password is right. null: the email has an account
   * and this is not its password. `confirmed` says they proved the email is theirs, and keeps it as their Recall password.
   */
  signUp(
    email: string,
    input: { name: string; password: string; state: string; confirmed: boolean },
  ): Promise<string | null>;
  /** Paystack's page for this payment, or why it was not opened. A throw means nobody knows. */
  payStart(email: string, input: { reference: string; amountKobo: number; back: string }): Promise<PayOpened>;
  /** What Paystack says about a payment. A throw means nobody knows. */
  payCheck(reference: string): Promise<PaySaid>;
  /** Emails the person. A throw means nobody knows; asking again with the same id never sends it twice. */
  letter(email: string, letter: LetterOut): Promise<LetterSaid>;
}
export const DOSINEX = Symbol("DOSINEX");

export class HttpDosinex implements DosinexPort {
  constructor(
    private readonly base: string,
    private readonly secret: string,
  ) {}
  private async get(email: string, path: string): Promise<unknown> {
    const res = await fetch(new URL(path, this.base), {
      headers: { Authorization: `Bearer ${signToken({ aud: "dosinex-recall", sub: email, secret: this.secret })}` },
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Dosinex answered ${res.status}`);
    return res.json();
  }
  private async post(email: string, path: string, body: object): Promise<unknown> {
    const res = await fetch(new URL(path, this.base), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${signToken({ aud: "dosinex-recall", sub: email, secret: this.secret })}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      // Its free host may be asleep and need a minute to wake.
      signal: AbortSignal.timeout(75_000),
      redirect: "error",
    });
    if (res.status === 409) return null;
    if (!res.ok) throw new Error(`Dosinex answered ${res.status}`);
    return res.json();
  }
  private async door(email: string, path: string, input: object): Promise<string | null> {
    const r = await this.post(email, path, input);
    return r === null ? null : Pass.parse(r).pass;
  }
  signIn(email: string, input: object) {
    return this.door(email, "/v1/recall/accounts/sign-in", input);
  }
  signUp(email: string, input: object) {
    return this.door(email, "/v1/recall/accounts/sign-up", input);
  }
  async payStart(email: string, input: object) {
    return Opened.parse(await this.post(email, "/v1/recall/payments", input));
  }
  async payCheck(reference: string) {
    return Said.parse(await this.post("payments@recall.invalid", "/v1/recall/payments/check", { reference }));
  }
  async letter(email: string, letter: LetterOut) {
    return Sent.parse(await this.post(email, "/v1/recall/letters", letter)).state;
  }
  async list(email: string) {
    return CvList.parse(await this.get(email, "/v1/recall/me/cvs"));
  }
  async cv(email: string, id: string) {
    const r = await this.get(email, `/v1/recall/me/cvs/${encodeURIComponent(id)}`);
    return r === null ? null : CvFacts.parse(r);
  }
  async page(email: string, slug: string) {
    const r = await this.get(email, `/v1/recall/pages/${encodeURIComponent(slug)}`);
    return r === null ? null : CvFacts.parse(r);
  }
}
