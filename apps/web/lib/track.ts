import { GA_IDS, makeConsent, makeTracker } from "@dosinex/recall/track";
import { PRIVACY_UPDATED } from "@/content/privacy-date";

/** The visitor's answer about Google Analytics, asked again whenever the policy changes. */
export const consent = makeConsent("dsx-consent", PRIVACY_UPDATED);

/** dosinex.com and people's own addresses on it. Recall counts for itself, and staging is not counted. */
export const isLive = (host: string) =>
  host === "dosinex.com" ||
  (/^[a-z0-9-]+\.dosinex\.com$/.test(host) && !/^(recall|admin|api|.*staging.*)\./.test(host));

/** The admin console, timed tests, and the pages opened from an email link that signs someone in. */
export const isSecret = (path: string) => /^\/(admin|assess|reset-password)(\/|$)/.test(path);

export const tracker = makeTracker({ id: GA_IDS.dosinex, consent, live: isLive, secret: isSecret });
