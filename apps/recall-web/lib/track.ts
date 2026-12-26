import { GA_IDS, makeConsent, makeTracker } from "@dosinex/recall/track";

/** Change this with Dosinex's privacy policy, which covers Recall too, and everyone is asked again. */
export const consent = makeConsent("recall-consent", "25 December 2026");

export const tracker = makeTracker({
  id: GA_IDS.recall,
  consent,
  live: (host) => host === "recall.dosinex.com",
  // Their address carries a one-use pass.
  secret: (path) => /^\/(connect|connect-extension|new-password)(\/|$)/.test(path),
});
