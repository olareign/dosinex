import { PASS_DAYS, PAYMENT_STATUS, SHARE_SORTS } from "@dosinex/recall";
import {
  EMAIL_KINDS,
  EMAIL_STATES,
  PersonId,
  PASS_FILTER,
  PERSON_STATUS,
  RANGES,
  type Range,
} from "@dosinex/recall/admin";
import { AdminRole } from "@dosinex/shared";
import { CollectionNameSchema, Slug, UserPlan, type CollectionName } from "../content/schemas";
import { PRODUCT_IDS } from "../content/billing";
import { ASSESSMENT_STATUSES, PAYMENT_STATUSES, RECRUITER_STATUSES } from "./store/admin-hiring";
import { OUTGOING_STATES } from "./outgoing-states";
import { ACTIVITY_TYPES, type ActivityType } from "./activity-types";

/*
 * Reading an admin page's filters from its URL. Everything comes in as text a person can edit, so each value is checked
 * and anything unrecognised is dropped rather than trusted. Pure and free of server code, so it is easy to test.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 25;

const first = (value: string | string[] | undefined): string | undefined =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

const text = (value: string | string[] | undefined, max = 100): string | undefined => first(value)?.slice(0, max);

/** The URL's page is 1-based; the code's is 0-based. Anything that is not a positive whole number is the first page. */
export function pageOf(sp: SearchParams): number {
  const n = Number(first(sp.page));
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n - 1 : 0;
}

const slugOf = (value: string | string[] | undefined) => {
  const parsed = Slug.safeParse(first(value));
  return parsed.success ? parsed.data : undefined;
};

const STATUSES = ["live", "changes", "unpublished", "suspended"] as const;
export type StatusFilter = (typeof STATUSES)[number];

export function usersQuery(sp: SearchParams) {
  const status = first(sp.status);
  const plan = UserPlan.safeParse(first(sp.plan));
  return {
    q: text(sp.q),
    plan: plan.success ? plan.data : undefined,
    status: STATUSES.find((s) => s === status),
    page: pageOf(sp),
  } as const;
}

export function contentQuery(sp: SearchParams): {
  collection: CollectionName;
  q?: string;
  slug?: string;
  page: number;
} {
  const collection = CollectionNameSchema.safeParse(first(sp.c));
  return {
    collection: collection.success ? collection.data : "projects",
    q: text(sp.q),
    slug: slugOf(sp.slug),
    page: pageOf(sp),
  };
}

export function teamQuery(sp: SearchParams) {
  const role = AdminRole.safeParse(first(sp.role));
  return { q: text(sp.q), role: role.success ? role.data : undefined, page: pageOf(sp) };
}

/** One search box and a page: Admin history. */
export function textQuery(sp: SearchParams) {
  return { q: text(sp.q), page: pageOf(sp) };
}

/** One of a fixed list of words, or nothing. */
const oneOf = <T extends string>(list: readonly T[], value: string | string[] | undefined): T | undefined =>
  list.find((x) => x === first(value));

export const recruitersQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  status: oneOf(RECRUITER_STATUSES, sp.status),
  page: pageOf(sp),
});

export const assessmentsQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  status: oneOf(ASSESSMENT_STATUSES, sp.status),
  page: pageOf(sp),
});

export const paymentsQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  status: oneOf(PAYMENT_STATUSES, sp.status),
  product: oneOf(PRODUCT_IDS, sp.product),
  page: pageOf(sp),
});

export const recallPeopleQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  status: oneOf(PERSON_STATUS, sp.status),
  pass: oneOf(PASS_FILTER, sp.pass),
  page: pageOf(sp),
});
export const recallPaymentsQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  status: oneOf(PAYMENT_STATUS, sp.status),
  pass: PASS_DAYS.find((d) => String(d) === first(sp.pass)),
  page: pageOf(sp),
});
export const recallEmailsQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  state: oneOf(EMAIL_STATES, sp.state),
  kind: oneOf(EMAIL_KINDS, sp.kind),
  page: pageOf(sp),
});
export const recallSharesQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  state: oneOf(["running", "ended"] as const, sp.state),
  sort: oneOf(SHARE_SORTS, sp.sort),
  /** The pass whose people are shown. */
  open: PersonId.safeParse(first(sp.open)).data,
  page: pageOf(sp),
});
/** How far back Recall's figures go. */
export const recallRange = (sp: SearchParams): Range => RANGES.find((d) => String(d) === first(sp.days)) ?? 30;

export const referralsQuery = (sp: SearchParams) => ({
  q: text(sp.q) ?? "",
  owedOnly: first(sp.owed) === "1",
  page: pageOf(sp),
});

export const outgoingQuery = (sp: SearchParams) => ({
  q: text(sp.q),
  state: OUTGOING_STATES.find((s) => s === first(sp.state)),
  page: pageOf(sp),
});

export function leadsQuery(sp: SearchParams) {
  return { q: text(sp.q), slug: slugOf(sp.slug), unreadOnly: first(sp.unread) === "1", page: pageOf(sp) };
}

export function activityQuery(sp: SearchParams): { type?: ActivityType; slug?: string; page: number } {
  const type = first(sp.type);
  return { type: ACTIVITY_TYPES.find((t) => t === type), slug: slugOf(sp.slug), page: pageOf(sp) };
}

export function paginate<T>(items: readonly T[], page: number, size: number = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const safe = Math.min(page, pages - 1);
  return { rows: items.slice(safe * size, safe * size + size), page: safe, pages, total: items.length };
}

/** A link to another page of the same list, keeping the filters. */
export function pageHref(basePath: string, params: Record<string, string | undefined>, page: number): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  if (page > 0) query.set("page", String(page + 1));
  const qs = query.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
