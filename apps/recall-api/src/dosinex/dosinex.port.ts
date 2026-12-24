import { CvFacts, CvList } from "@dosinex/recall";
import { signToken } from "@dosinex/recall/tokens";
import { z } from "zod";

const Pass = z.object({ pass: z.string().nullable() });

/** What Recall may ask Dosinex, always about one person. It reads, and opens a new account; it changes nothing else. */
export interface DosinexPort {
  list(email: string): Promise<CvList>;
  /** null: that CV is not there, or is not theirs. */
  cv(email: string, id: string): Promise<CvFacts | null>;
  /** null: there is no published page with that name. */
  page(email: string, slug: string): Promise<CvFacts | null>;
  /** A one-use pass for the person, or null: that email and password do not go together. */
  signIn(email: string, input: { password: string; state: string }): Promise<string | null>;
  /** A one-use pass for a new account, or null: that email already has one. */
  signUp(email: string, input: { name: string; password: string; state: string }): Promise<string | null>;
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
  private async post(email: string, path: string, body: object): Promise<string | null> {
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
    return Pass.parse(await res.json()).pass;
  }
  signIn(email: string, input: object) {
    return this.post(email, "/v1/recall/accounts/sign-in", input);
  }
  signUp(email: string, input: object) {
    return this.post(email, "/v1/recall/accounts/sign-up", input);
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
