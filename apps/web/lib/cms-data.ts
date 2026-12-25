import "server-only";
import { cache } from "react";
import { isPro } from "@/content/billing";
import { myPlan } from "./billing-api";
import { requireAccount } from "./session";
import { myUnreadLeads } from "./leads-api";
import { getDraft, getPublishedFresh, SiteError } from "./site";
import { weekViewsCached } from "./stats-cache";

/**
 * Everything the dashboard renders from, loaded once per request (layout + page share it).
 * Always reads fresh from Redis: the CMS must never show a cached draft.
 */
export const getCmsContext = cache(async () => {
  const { email, account } = await requireAccount();
  const [draft, published, unread, weekViews, planTag] = await Promise.all([
    getDraft(account.slug),
    getPublishedFresh(account.slug),
    // A badge, not the page: if the API is slow to answer, the dashboard still opens and the badge shows nothing.
    myUnreadLeads(email).catch((err: unknown) => {
      console.error("[leads] unread count unavailable:", err instanceof Error ? err.message : err);
      return 0;
    }),
    weekViewsCached(account.slug),
    // Also only a tag: without an answer it is left out, and Plan still says what the person is on.
    isPro(account)
      ? myPlan(email).catch((err: unknown) => {
          console.error("[billing] plan tag unavailable:", err instanceof Error ? err.message : err);
          return null;
        })
      : null,
  ]);
  if (!draft) throw new SiteError("NOT_FOUND", `Draft missing for ${account.slug}`);
  return { email, account, draft, published, unread, weekViews, planTag };
});
