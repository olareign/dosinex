import { getSession, setSession } from "./store";

/**
 * Which site the person is on. The browser tells Recall the address of a tab only after they open Recall on it, and
 * takes it back when that tab moves to another site.
 */
export type Site =
  | { kind: "site"; host: string }
  /** A page that is not a website, such as a new tab: the interview may be in another app. */
  | { kind: "none" }
  | { kind: "unknown" };

/** `hidden` is the tab the browser would not name even when Recall was opened on it: one of the browser's own pages. */
export function siteOf(tab: { id?: number | undefined; url?: string | undefined } | undefined, hidden?: number): Site {
  if (!tab) return { kind: "unknown" };
  if (!tab.url) return { kind: hidden !== undefined && tab.id === hidden ? "none" : "unknown" };
  try {
    const { protocol, hostname } = new URL(tab.url);
    return (protocol === "https:" || protocol === "http:") && hostname
      ? { kind: "site", host: hostname }
      : { kind: "none" };
  } catch {
    return { kind: "unknown" };
  }
}

/** Once that tab loads anything else, what was known about it no longer holds. */
export async function forgetHidden(tabId: number): Promise<void> {
  if ((await getSession()).hidden === tabId) await setSession({ hidden: -1 });
}
