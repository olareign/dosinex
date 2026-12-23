import type { Db, Row } from "@dosinex/shared";
import { z } from "zod";

/*
 * What Dosinex Recall may read: a signed-in person's own CVs, and pages anyone can already open. Career facts only.
 * Contact details, private details, referees and photos are never selected into the answer.
 */

const str = z.string().catch("");
const year = z.union([z.number(), z.string()]).transform(String).catch("");
const list = <T extends z.ZodType>(item: T) => z.array(item).catch([]);
const Page = z.object({
  profile: z.object({ name: str, headline: str, summary: str }),
  competencies: list(z.string()),
  experiences: list(z.object({ id: z.string(), role: str, company: str, startYear: year, endYear: year, notes: str })),
  projects: list(z.object({ id: z.string(), title: str, role: str, scope: str, startYear: year, endYear: year })),
  certifications: list(z.object({ id: z.string(), title: str, issuer: str, year })),
  education: list(z.object({ id: z.string(), qualification: str, institution: str, startYear: year, endYear: year })),
});
type Page = z.infer<typeof Page>;
const Overlay = z.object({
  headline: str,
  summary: str,
  competencies: list(z.string()),
  experiences: list(z.object({ id: z.string(), notes: str })),
  projects: list(z.string()),
  certifications: list(z.string()),
});

const pick = <T extends { id: string }>(items: T[], ids: string[]) =>
  [...new Set(ids)].flatMap((id) => items.find((i) => i.id === id) ?? []);

function facts(id: string, label: string, page: Page, job = { title: "", company: "" }) {
  return {
    id,
    label,
    jobTitle: job.title,
    jobCompany: job.company,
    headline: page.profile.headline,
    summary: page.profile.summary,
    skills: page.competencies,
    roles: page.experiences.map((e) => ({
      id: e.id,
      role: e.role,
      company: e.company,
      from: e.startYear,
      to: e.endYear,
      notes: e.notes,
    })),
    projects: page.projects.map((p) => ({
      id: p.id,
      title: p.title,
      role: p.role,
      from: p.startYear,
      to: p.endYear,
      notes: p.scope,
    })),
    certifications: page.certifications.map((c) => ({ id: c.id, title: c.title, issuer: c.issuer, year: c.year })),
    education: page.education.map((e) => ({
      id: e.id,
      qualification: e.qualification,
      institution: e.institution,
      from: e.startYear,
      to: e.endYear,
    })),
  };
}

export class RecallService {
  constructor(private readonly db: Db) {}

  private async mine(email: string) {
    const [row] = await this.db.query<Row & { slug: string; name: string; draft: unknown; draft_updated_at: string }>(
      "select u.slug, u.name, s.draft, s.draft_updated_at from users u join sites s on s.slug = u.slug where u.email = $1",
      [email],
    );
    return row ?? null;
  }

  /** The names of the person's CVs, and nothing from inside them. */
  async list(email: string) {
    const page = await this.mine(email);
    if (!page) return { page: null, cvs: [] };
    const versions = await this.db.query<
      Row & { id: string; name: string; job_title: string; job_company: string; updated_at: string }
    >(
      "select id, name, job_title, job_company, updated_at from tailored_cvs where slug = $1 order by updated_at desc",
      [page.slug],
    );
    return {
      page: { slug: page.slug, name: page.name },
      cvs: [
        {
          id: "main",
          name: "Main CV",
          jobTitle: "",
          jobCompany: "",
          updatedAt: new Date(page.draft_updated_at).toISOString(),
        },
        ...versions.map((v) => ({
          id: v.id,
          name: v.name,
          jobTitle: v.job_title,
          jobCompany: v.job_company,
          updatedAt: new Date(v.updated_at).toISOString(),
        })),
      ],
    };
  }

  /** One of the person's own CVs; null for anyone else's, or one that is gone. */
  async cv(email: string, id: string) {
    const mine = await this.mine(email);
    if (!mine) return null;
    const page = Page.parse(mine.draft);
    if (id === "main") return facts("main", "Main CV", page);
    const [v] = await this.db.query<Row & { name: string; job_title: string; job_company: string; overlay: unknown }>(
      "select name, job_title, job_company, overlay from tailored_cvs where id = $1 and slug = $2",
      [id, mine.slug],
    );
    if (!v) return null;
    const o = Overlay.parse(v.overlay);
    const notes = new Map(o.experiences.map((e) => [e.id, e.notes]));
    const tailored: Page = {
      ...page,
      profile: { ...page.profile, headline: o.headline, summary: o.summary },
      competencies: o.competencies,
      experiences: pick(
        page.experiences,
        o.experiences.map((e) => e.id),
      ).map((e) => ({ ...e, notes: notes.get(e.id) ?? "" })),
      projects: pick(page.projects, o.projects),
      certifications: pick(page.certifications, o.certifications),
    };
    return facts(id, v.name, tailored, { title: v.job_title, company: v.job_company });
  }

  /** A page anyone can open: published, and not suspended. */
  async published(slug: string) {
    const [row] = await this.db.query<Row & { published: unknown }>(
      `select published from sites where slug = $1 and published is not null
       and coalesce(published->'settings'->>'status', '') <> 'suspended' and coalesce(draft->'settings'->>'status', '') <> 'suspended'`,
      [slug],
    );
    if (!row) return null;
    const page = Page.parse(row.published);
    return facts("page", page.profile.name, page);
  }
}
