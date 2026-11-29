import "server-only";
import { unstable_cache } from "next/cache";
import { getCvDownloads, getDayViews, getProjectViews, type DayViews } from "./site";

/*
 * The dashboard's view and download counts, cached for five minutes per page. They are read on every dashboard page
 * (the sidebar's week chart) and each read is a paid Upstash command, while a count a few minutes old is fine for a
 * chart. The key carries the UTC day, so a new day never shows yesterday's numbers.
 */

export const STATS_TTL_SECONDS = 300;
export const statsTag = (slug: string) => `stats:${slug}`;
const day = (now: Date) => now.toISOString().slice(0, 10);

export function dayViewsCached(slug: string, days: number, now: Date = new Date()): Promise<DayViews[]> {
  return unstable_cache(() => getDayViews(slug, days, now), ["day-views", slug, String(days), day(now)], {
    revalidate: STATS_TTL_SECONDS,
    tags: [statsTag(slug)],
  })();
}

export const weekViewsCached = (slug: string, now: Date = new Date()) => dayViewsCached(slug, 7, now);

export function projectViewsCached(slug: string, projectIds: readonly string[]): Promise<Record<string, number>> {
  const ids = [...projectIds].sort();
  return unstable_cache(() => getProjectViews(slug, ids), ["project-views", slug, ids.join(",")], {
    revalidate: STATS_TTL_SECONDS,
    tags: [statsTag(slug)],
  })();
}

export function cvDownloadsCached(slug: string): Promise<number> {
  return unstable_cache(() => getCvDownloads(slug), ["cv-downloads", slug], {
    revalidate: STATS_TTL_SECONDS,
    tags: [statsTag(slug)],
  })();
}
