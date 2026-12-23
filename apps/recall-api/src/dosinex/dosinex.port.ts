import { CvFacts, CvList } from "@dosinex/recall";
import { signToken } from "@dosinex/recall/tokens";

/** What Recall may ask Dosinex, always on behalf of one signed-in person. Read only. */
export interface DosinexPort {
  list(email: string): Promise<CvList>;
  /** null: that CV is not there, or is not theirs. */
  cv(email: string, id: string): Promise<CvFacts | null>;
  /** null: there is no published page with that name. */
  page(email: string, slug: string): Promise<CvFacts | null>;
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
