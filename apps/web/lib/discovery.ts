import "server-only";
import { toCandidate, type Candidate } from "@/content/discovery";
import { Site } from "@/content/schemas";
import { db } from "./db";

/*
 * Which professionals a recruiter can find: published pages whose owner switched on "Let recruiters find me", that
 * are not suspended. A demo recruiter sees only demo pages and a real recruiter only real ones, so the demo can never
 * reach live data and live data never shows in the demo.
 *
 * Every page is matched in memory: fine for thousands of pages. Past that, move matching into Postgres (full-text
 * index over the published document) — see docs/decisions.md.
 */

type Row = { slug: string; published: unknown };

/** Most pages one search reads. A safety bound, not a product limit. */
export const DISCOVERY_SCAN_MAX = 5000;

export async function discoverableCandidates(demo: boolean): Promise<Candidate[]> {
  const rows = await db().query<Row>(
    `select s.slug, s.published
       from sites s join users u on u.slug = s.slug
      where s.published is not null
        and s.published -> 'settings' ->> 'discoverable' = 'true'
        and coalesce(s.published -> 'settings' ->> 'status', 'published') <> 'suspended'
        and u.is_demo = $1
      order by s.published_at desc
      limit $2`,
    [demo, DISCOVERY_SCAN_MAX],
  );
  const out: Candidate[] = [];
  for (const row of rows) {
    const site = Site.safeParse(row.published);
    if (site.success) out.push(toCandidate(row.slug, site.data));
  }
  return out;
}

/** One professional's recruiter view, under the same rules as search. Null when not findable by this recruiter. */
export async function discoverableCandidate(slug: string, demo: boolean): Promise<Candidate | null> {
  const rows = await db().query<Row>(
    `select s.slug, s.published
       from sites s join users u on u.slug = s.slug
      where s.slug = $1
        and s.published is not null
        and s.published -> 'settings' ->> 'discoverable' = 'true'
        and coalesce(s.published -> 'settings' ->> 'status', 'published') <> 'suspended'
        and u.is_demo = $2`,
    [slug, demo],
  );
  const site = rows[0] ? Site.safeParse(rows[0].published) : null;
  return site?.success ? toCandidate(slug, site.data) : null;
}
