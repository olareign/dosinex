import { DEMO_EMAIL_DOMAIN } from "./demo-seed";
import { DEMO_SLUG_PREFIX } from "./schemas";

/*
 * The one rule for "this is demo data, not a real customer": a page address starting with demo-, an email at the
 * reserved demo domain, or an account flagged is_demo. The admin console, its totals and the activity log leave
 * everything that matches out, so they only ever show organic use. (SQL uses the same rule: DEMO_SQL below.)
 */
export const isDemoData = (x: { slug?: string | null; email?: string | null; isDemo?: boolean | null }): boolean =>
  Boolean(
    x.isDemo ||
    (x.slug && x.slug.startsWith(DEMO_SLUG_PREFIX)) ||
    (x.email && x.email.toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`)),
  );

/** LIKE patterns for the same rule in SQL. Passed as parameters, never pasted into the query text. */
export const DEMO_SLUG_LIKE = `${DEMO_SLUG_PREFIX}%`;
export const DEMO_EMAIL_LIKE = `%@${DEMO_EMAIL_DOMAIN}`;
