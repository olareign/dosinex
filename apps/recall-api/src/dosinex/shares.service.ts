import { Inject, Injectable } from "@nestjs/common";
import {
  type CvFacts,
  type DosinexCvs,
  PageInput,
  pageNameFrom,
  type Share,
  ShareInput,
  type ShareResult,
} from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { Database, iso, type Q } from "../database/database.js";
import { addItems, type NewItem } from "../memory/items.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { Providers } from "../providers.js";
import { need } from "../settings.js";

const cut = (s: string, max: number) => s.replaceAll("\0", "").trim().slice(0, max);
const span = (from: string, to: string) => cut(from ? `${from} to ${to || "now"}` : to, 60);

/** One CV as items. Contact details are not part of what Dosinex sends, so they cannot end up here. */
export function itemsFromCv(cv: CvFacts): NewItem[] {
  const item = (kind: NewItem["kind"], title: string, body = "", organisation = "", period = ""): NewItem => ({
    kind,
    title: cut(title, 200),
    body: cut(body, 4000),
    organisation: cut(organisation, 160),
    period,
    certainty: "cv",
  });
  return [
    ...cv.roles.map((r) => item("role", r.role, r.notes, r.company, span(r.from, r.to))),
    ...cv.projects.map((p) =>
      item(
        "project",
        p.title,
        [p.role && `My role: ${p.role}`, p.notes].filter(Boolean).join("\n"),
        "",
        span(p.from, p.to),
      ),
    ),
    ...cv.skills.map((s) => item("skill", s)),
    ...cv.certifications.map((c) => item("skill", c.title, "", c.issuer, c.year)),
    ...cv.education.map((e) => item("skill", e.qualification, "", e.institution, span(e.from, e.to))),
  ].filter((i) => i.title);
}

@Injectable()
export class SharesService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
  ) {}

  private async ask<T>(job: () => Promise<T>): Promise<T> {
    try {
      return await job();
    } catch (err) {
      console.error("[dosinex] no answer:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
      throw new ApiProblem(
        503,
        "DOSINEX_AWAY",
        "Dosinex did not answer. Try again in a minute, or upload your CV instead.",
      );
    }
  }

  /** The person's CVs by name. Nothing inside them is read until they tick one. */
  async cvs(me: Account): Promise<DosinexCvs> {
    await this.db.as(me.id, (q) => need(q, me, "cvs"));
    let list;
    try {
      list = await this.providers.dosinex(me).list(me.email);
    } catch {
      return { reachable: false, page: null, cvs: [] };
    }
    const shared = new Map(
      (
        await this.db.as(me.id, (q) =>
          q.query("select ref, synced_at from shares where account_id = $1 and kind <> 'page'", [me.id]),
        )
      ).map((r) => [r.ref as string, iso(r.synced_at)]),
    );
    return {
      reachable: true,
      page: list.page,
      cvs: list.cvs.map((c) => {
        const at = shared.get(c.id);
        return {
          ...c,
          shared: at !== undefined,
          changed: at !== undefined && Date.parse(c.updatedAt) > Date.parse(at),
        };
      }),
    };
  }

  async shares(me: Account): Promise<Share[]> {
    const rows = await this.db.as(me.id, (q) =>
      q.query(
        `select s.*, (select count(*)::int from items i where i.share_id = s.id and i.state <> 'removed') as n
         from shares s where s.account_id = $1 order by s.created_at desc, s.id`,
        [me.id],
      ),
    );
    return rows.map((r) => ({
      id: r.id as string,
      kind: r.kind as Share["kind"],
      label: r.label as string,
      jobTitle: r.job_title as string,
      jobCompany: r.job_company as string,
      itemCount: Number(r.n),
      createdAt: iso(r.created_at),
    }));
  }

  private async store(q: Q, me: Account, kind: Share["kind"], ref: string, cv: CvFacts): Promise<ShareResult> {
    const label = kind === "page" ? `Page: ${ref}` : cv.label;
    const [share] = await q.query<{ id: string }>(
      `insert into shares (account_id, kind, ref, label, job_title, job_company) values ($1, $2, $3, $4, $5, $6)
       on conflict (account_id, kind, ref) do update set label = excluded.label, job_title = excluded.job_title, job_company = excluded.job_company, synced_at = now()
       returning id`,
      [me.id, kind, ref, cut(label, 200), cut(cv.jobTitle, 200), cut(cv.jobCompany, 200)],
    );
    return addItems(q, me.id, itemsFromCv(cv), {
      origin: kind === "page" ? "page" : "dosinex",
      label: kind === "page" ? label : `Dosinex: ${label}`,
      shareId: share!.id,
    });
  }

  async share(me: Account, body: unknown): Promise<ShareResult> {
    const ids = [...new Set(read(ShareInput, body).ids)];
    await this.db.as(me.id, (q) => need(q, me, "cvs"));
    const cvs: CvFacts[] = [];
    for (const id of ids) {
      const cv = await this.ask(() => this.providers.dosinex(me).cv(me.email, id));
      if (!cv) throw notFound("One of those CVs");
      cvs.push(cv);
    }
    return this.db.as(me.id, async (q) => {
      const sum = { added: 0, alreadyKnown: 0 };
      for (const [n, cv] of cvs.entries()) {
        const r = await this.store(q, me, ids[n] === "main" ? "main" : "version", ids[n]!, cv);
        sum.added += r.added;
        sum.alreadyKnown += r.alreadyKnown;
      }
      return sum;
    });
  }

  async page(me: Account, body: unknown): Promise<ShareResult> {
    const { address } = read(PageInput, body);
    const slug = pageNameFrom(address);
    if (!slug) {
      const message = "Use your Dosinex page address, like dosinex.com/your-name";
      throw new ApiProblem(400, "CHECK_FIELDS", message, { address: message });
    }
    await this.db.as(me.id, (q) => need(q, me, "cvs"));
    const cv = await this.ask(() => this.providers.dosinex(me).page(me.email, slug));
    if (!cv) {
      const message = "We could not find a published page there. Publish it on Dosinex first, or check the spelling.";
      throw new ApiProblem(404, "NOT_FOUND", message, { address: message });
    }
    return this.db.as(me.id, (q) => this.store(q, me, "page", slug, cv));
  }

  async refresh(me: Account, id: string): Promise<ShareResult> {
    const [s] = await this.db.as(me.id, (q) =>
      q.query<{ kind: Share["kind"]; ref: string }>("select kind, ref from shares where id = $1 and account_id = $2", [
        id,
        me.id,
      ]),
    );
    if (!s) throw notFound("That CV");
    await this.db.as(me.id, (q) => need(q, me, "cvs"));
    const from = this.providers.dosinex(me);
    const cv = await this.ask(() => (s.kind === "page" ? from.page(me.email, s.ref) : from.cv(me.email, s.ref)));
    if (!cv) throw notFound("That CV");
    return this.db.as(me.id, async (q) => {
      // Sharing may have been stopped while Dosinex was answering.
      if (!(await q.query("select 1 from shares where id = $1 and account_id = $2 for update", [id, me.id])).length)
        throw notFound("That CV");
      return this.store(q, me, s.kind, s.ref, cv);
    });
  }

  /** Recall stops reading that CV at once. `forget` also removes what came from it. */
  async stop(me: Account, id: string, forget: boolean): Promise<void> {
    await this.db.as(me.id, async (q) => {
      if (forget) await q.query("delete from items where share_id = $1 and account_id = $2", [id, me.id]);
      if (!(await q.query("delete from shares where id = $1 and account_id = $2 returning id", [id, me.id])).length)
        throw notFound("That CV");
    });
  }
}
