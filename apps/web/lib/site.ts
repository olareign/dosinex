import { isPro } from "@/content/billing";
import { currentSettings } from "@/lib/plans";
import { users } from "@/lib/store";
import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { z } from "zod";
import {
  collections,
  isDemoSlug,
  Lead,
  LeadInput,
  PublishableSite,
  Site,
  Slug,
  type CollectionItem,
  type CollectionName,
  type SiteInput,
} from "@/content/schemas";
import { recordActivity } from "./activity";
import { keys, redis } from "./redis";
import { leads, sites } from "./store";

const VIEW_TTL_SECONDS = 90 * 24 * 60 * 60;

export type SiteErrorCode = "NOT_FOUND" | "INVALID" | "SUSPENDED";

export class SiteError extends Error {
  constructor(
    readonly code: SiteErrorCode,
    message: string,
    readonly issues: z.core.$ZodIssue[] = [],
  ) {
    super(message);
    this.name = "SiteError";
  }
}

/** Cache tag shared by every public page of one site. Prefixed so it can't collide with other tags. */
export const siteTag = (slug: string) => `site:${slug}`;

/** Tag on the Featured ranking: dropped whenever a page goes live, changes or is suspended, so the list follows. */
export const FEATURED_TAG = "featured";

function parseSite(raw: unknown, key: string): Site {
  const parsed = Site.safeParse(raw);
  if (!parsed.success) {
    // Stored data that no longer matches the schema is a bug or a migration gap: fail loudly.
    throw new SiteError("INVALID", `Stored ${key} does not match the Site schema`, parsed.error.issues);
  }
  return parsed.data;
}

function assertSlug(slug: string): string {
  const parsed = Slug.safeParse(slug);
  if (!parsed.success) throw new SiteError("INVALID", `Invalid slug: ${slug}`, parsed.error.issues);
  return parsed.data;
}

// ── Draft ───────────────────────────────────────────────────────────────────

export async function getDraft(slug: string): Promise<Site | null> {
  const s = assertSlug(slug);
  const raw = await sites().getDraft(s);
  return raw === null ? null : parseSite(raw, `draft of /${s}`);
}

/**
 * The plan's project limit, set by an Owner. It only stops adding: a page already over the limit (because the limit was
 * lowered, or Pro ran out) can still be edited and trimmed.
 */
async function checkProjectLimit(slug: string, count: number, now: Date): Promise<void> {
  if (count === 0) return;
  const settings = await currentSettings();
  if (settings.free.projects === null && settings.pro.projects === null) return;
  const account = (await users().getBySlug(slug))?.record;
  if (!account || account.isDemo) return;
  const limit = isPro(account, now) ? settings.pro.projects : settings.free.projects;
  if (limit === null || count <= limit) return;
  if (count <= ((await getDraft(slug))?.projects.length ?? 0)) return;
  const message = `Your plan holds ${limit} ${limit === 1 ? "project" : "projects"}. Remove one, or move to a bigger plan.`;
  throw new SiteError("INVALID", message, [{ code: "custom", path: ["projects"], message, input: undefined }]);
}

/** Validates the whole document and stamps `updatedAt`. */
export async function saveDraft(slug: string, site: SiteInput, now: Date = new Date()): Promise<Site> {
  const s = assertSlug(slug);
  const parsed = Site.safeParse({ ...site, updatedAt: now.toISOString() });
  if (!parsed.success) throw new SiteError("INVALID", "Draft failed validation", parsed.error.issues);
  await checkProjectLimit(s, parsed.data.projects.length, now);
  await sites().put(s, { draft: parsed.data });
  return parsed.data;
}

/**
 * Replaces one collection array in the draft. Array order is display order.
 * Read-modify-write: safe because a site has exactly one editor (multi-editor is out of scope).
 */
export async function updateCollection<N extends CollectionName>(
  slug: string,
  name: N,
  items: z.input<(typeof collections)[N]["schema"]>[],
  now: Date = new Date(),
): Promise<CollectionItem<N>[]> {
  const draft = await getDraft(slug);
  if (!draft) throw new SiteError("NOT_FOUND", `No draft for ${slug}`);
  const parsed = z.array(collections[name].schema).safeParse(items);
  if (!parsed.success) throw new SiteError("INVALID", `Invalid ${name}`, parsed.error.issues);
  const ids = parsed.data.map((i) => i.id);
  if (new Set(ids).size !== ids.length) throw new SiteError("INVALID", `Duplicate ids in ${name}`);
  const saved = await saveDraft(slug, { ...draft, [name]: parsed.data }, now);
  return saved[name] as CollectionItem<N>[];
}

// ── Published ───────────────────────────────────────────────────────────────

/** Uncached read for the CMS (needs the real `publishedAt` to show "Unpublished changes"). */
export async function getPublishedFresh(slug: string): Promise<Site | null> {
  const s = assertSlug(slug);
  const raw = await sites().getPublished(s);
  return raw === null ? null : parseSite(raw, `published copy of /${s}`);
}

/** Thrown inside the cached read so a missing page is never stored: `unstable_cache` keeps return values, not errors. */
class NotLive extends Error {}

/**
 * Public read. A live page is cached per slug and tagged, so it costs zero Redis reads until the next publish.
 * Suspended sites resolve to null so the public gets a 404 (PRD §8.1). A miss is deliberately not cached: if it were,
 * a visit before the first publish would keep returning 404 for as long as the stored "nothing here" stayed fresh.
 */
export async function getPublished(slug: string): Promise<Site | null> {
  const valid = Slug.safeParse(slug);
  if (!valid.success) return null; // any unknown path under /[slug] is simply a 404
  const read = unstable_cache(
    async () => {
      const site = await getPublishedFresh(valid.data);
      if (!site || site.settings.status === "suspended") throw new NotLive();
      return site;
    },
    ["site-published", valid.data],
    { tags: [siteTag(valid.data)] },
  );
  let cached: Site | null;
  try {
    cached = await read();
  } catch (err) {
    if (err instanceof NotLive) return null;
    throw err;
  }
  // The data cache outlives deployments, so an entry written before a schema change lacks any field added since
  // (it once crashed a page on a new setting). Parsing again fills in the defaults.
  return cached ? Site.parse(cached) : null;
}

/** Validate draft for publishing → copy to published with `publishedAt = now` → drop the public cache. */
export async function publish(slug: string, now: Date = new Date()): Promise<Site> {
  const draft = await getDraft(slug);
  if (!draft) throw new SiteError("NOT_FOUND", `No draft for ${slug}`);
  const current = await getPublishedFresh(slug);
  if (draft.settings.status === "suspended" || current?.settings.status === "suspended") {
    throw new SiteError("SUSPENDED", "This site is suspended and cannot be published");
  }
  const checked = PublishableSite.safeParse(draft);
  if (!checked.success) throw new SiteError("INVALID", "Draft is not ready to publish", checked.error.issues);

  const published: Site = {
    ...checked.data,
    publishedAt: now.toISOString(),
    settings: { ...checked.data.settings, status: "published" },
  };
  await sites().publish(slug, { doc: published, publishedAt: now.toISOString() });
  // Expire immediately (not stale-while-revalidate): the engineer expects to see the change at once.
  revalidateTag(siteTag(slug), { expire: 0 });
  revalidateTag(FEATURED_TAG, { expire: 0 });
  await recordActivity({ type: "publish", slug, detail: "Published the page", at: now });
  return published;
}

/**
 * Every registered page address, from the Redis index kept in every mode. The sitemap and the Featured list read this
 * often, and the index answers without waking the database; the admin overview reads the full list from the page store.
 */
export async function listSiteSlugs(): Promise<string[]> {
  // Demo pages never appear on Featured or in the sitemap.
  return (await redis().smembers(keys.sites())).filter((slug) => !isDemoSlug(slug));
}

// ── Views ───────────────────────────────────────────────────────────────────

const ProjectId = z.string().min(1).max(64);

/**
 * Counts one "Download CV" click. Counted from the button rather than inside the PDF route because that route is
 * cached at the CDN, so the server never sees most downloads. Unknown slugs are ignored.
 */
export async function recordCvDownload(slug: string): Promise<void> {
  const valid = Slug.safeParse(slug);
  if (!valid.success) return;
  if (!(await redis().sismember(keys.sites(), valid.data))) return;
  await redis().incr(keys.cvDownloads(valid.data));
}

export async function getCvDownloads(slug: string): Promise<number> {
  return Number((await redis().get<number>(keys.cvDownloads(assertSlug(slug)))) ?? 0);
}

/** Counts a page view (daily bucket, 90-day TTL) or a project view. Unknown slugs are ignored. */
export async function recordView(slug: string, projectId?: string, now: Date = new Date()): Promise<void> {
  const valid = Slug.safeParse(slug);
  if (!valid.success) return;
  if (projectId !== undefined && !ProjectId.safeParse(projectId).success) return;
  // Don't let anonymous beacons create counters for sites that don't exist.
  const exists = await redis().sismember(keys.sites(), valid.data);
  if (!exists) return;

  if (projectId !== undefined) {
    await redis().incr(keys.viewsProject(valid.data, projectId));
    return;
  }
  const key = keys.viewsDay(valid.data, now.toISOString().slice(0, 10));
  const p = redis().pipeline();
  p.incr(key);
  p.expire(key, VIEW_TTL_SECONDS);
  await p.exec();
}

// ── Leads ───────────────────────────────────────────────────────────────────

/** Stores an enquiry, newest first, keeping the latest 500, and counts it as unread. */
export async function addLead(slug: string, input: LeadInput, now: Date = new Date()): Promise<Lead> {
  const s = assertSlug(slug);
  const parsed = LeadInput.safeParse(input);
  if (!parsed.success) throw new SiteError("INVALID", "Invalid enquiry", parsed.error.issues);
  const lead: Lead = { ...parsed.data, id: crypto.randomUUID(), createdAt: now.toISOString(), read: false };
  await leads().add(s, lead);
  // Who wrote to whom, never what they said.
  await recordActivity({ type: "lead", slug: s, detail: "Received an enquiry", at: now });
  return lead;
}

// ── View counters (dashboard) ───────────────────────────────────────────────

export type DayViews = { date: string; views: number };

/** Page views for the last `days` UTC days ending today, oldest first. */
export async function getDayViews(slug: string, days: number, now: Date = new Date()): Promise<DayViews[]> {
  const s = assertSlug(slug);
  const dates = Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - (days - 1 - i));
    return d.toISOString().slice(0, 10);
  });
  const counts = await redis().mget<(number | null)[]>(...dates.map((d) => keys.viewsDay(s, d)));
  return dates.map((date, i) => ({ date, views: Number(counts[i] ?? 0) }));
}

/** Page views for the 7 UTC days ending today, oldest first. */
export const getWeekViews = (slug: string, now: Date = new Date()): Promise<DayViews[]> => getDayViews(slug, 7, now);

/** All-time views per project id. */
export async function getProjectViews(slug: string, projectIds: readonly string[]): Promise<Record<string, number>> {
  const s = assertSlug(slug);
  if (projectIds.length === 0) return {};
  const counts = await redis().mget<(number | null)[]>(...projectIds.map((id) => keys.viewsProject(s, id)));
  return Object.fromEntries(projectIds.map((id, i) => [id, Number(counts[i] ?? 0)]));
}
