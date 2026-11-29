import { iso, type Db } from "@dosinex/shared";

export type Lead = {
  id: string;
  name: string;
  email: string;
  company?: string;
  message: string;
  read: boolean;
  createdAt: string;
};

export type Page<T> = { items: T[]; total: number; page: number; pageSize: number; totalPages: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Enquiries people sent to a professional's page. Every query is scoped to the page of the signed-in owner, found
 * from their email here: the caller never says which page, so nobody can read another page's enquiries.
 */
export class LeadsService {
  constructor(private readonly db: Db) {}

  /** The page address owned by this email, or null (a recruiter or an account without a page). */
  async slugFor(email: string): Promise<string | null> {
    const [row] = await this.db.query<{ slug: string }>("select slug from users where email = $1", [email]);
    return row?.slug ?? null;
  }

  async list(slug: string, page: number, pageSize: number): Promise<Page<Lead>> {
    const [{ n }] = await this.db.query<{ n: string }>("select count(*) as n from leads where slug = $1", [slug]);
    const total = Number(n);
    const rows = await this.db.query<{
      id: string;
      name: string;
      email: string;
      company: string | null;
      message: string;
      read: boolean;
      created_at: unknown;
    }>(
      "select id, name, email, company, message, read, created_at from leads where slug = $1 order by created_at desc, id limit $2 offset $3",
      [slug, pageSize, (page - 1) * pageSize],
    );
    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        ...(r.company ? { company: r.company } : {}),
        message: r.message,
        read: r.read,
        createdAt: iso(r.created_at),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async unread(slug: string): Promise<number> {
    const [{ n }] = await this.db.query<{ n: string }>(
      "select count(*) as n from leads where slug = $1 and read = false",
      [slug],
    );
    return Number(n);
  }

  /** False when there is no such enquiry on this page (including a malformed id). */
  async markRead(slug: string, id: string): Promise<boolean> {
    if (!UUID.test(id)) return false;
    const rows = await this.db.query("update leads set read = true where slug = $1 and id = $2 returning id", [
      slug,
      id,
    ]);
    return rows.length > 0;
  }

  async markAllRead(slug: string): Promise<void> {
    await this.db.query("update leads set read = true where slug = $1 and read = false", [slug]);
  }
}
