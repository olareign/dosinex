import type { ExtensionCues } from "@dosinex/recall/extension";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Failure, readCues } from "./api";
import { shortcut } from "./shortcut";
import { forgetHidden, type Site, siteOf } from "./site";
import { getLocal, getSession, saveLink } from "./store";

type Stored = Awaited<ReturnType<typeof getLocal>> & Pick<Awaited<ReturnType<typeof getSession>>, "sharing" | "live">;

/** What is saved in this browser, kept up to date across windows. Null until it has been read. */
export function useStored(): Stored | null {
  const [stored, setStored] = useState<Stored | null>(null);
  useEffect(() => {
    let turn = 0;
    const read = async () => {
      const mine = ++turn;
      const [local, session] = await Promise.all([getLocal(), getSession()]);
      if (mine === turn)
        setStored({ ...local, ...(session.sharing && { sharing: true }), ...(session.live && { live: true }) });
    };
    void read();
    chrome.storage.onChanged.addListener(read);
    return () => chrome.storage.onChanged.removeListener(read);
  }, []);
  return stored;
}

/** The site in front of the person in this window. Null until the browser has answered. */
export function useSite(): Site | null {
  const [site, setSite] = useState<Site | null>(null);
  useEffect(() => {
    let turn = 0;
    // When each tab last began to load. Kept here as well, so nothing waits for what is saved to catch up.
    const loaded = new Map<number, number>();
    const read = async () => {
      const mine = ++turn;
      const [[tab], { hidden = -1, openedAt = 0 }] = await Promise.all([
        chrome.tabs.query({ active: true, currentWindow: true }),
        getSession(),
      ]);
      if (mine === turn) setSite(siteOf(tab, (loaded.get(hidden) ?? 0) < openedAt ? hidden : undefined));
    };
    const run = () => void read().catch(() => setSite({ kind: "unknown" }));
    run();
    // Closed first and asked afterwards, so nothing meant for the last page is seen on the next one.
    const moved = (tabId: number, { status }: { status?: string | undefined }) => {
      if (status !== "loading") return run();
      turn++;
      loaded.set(tabId, Date.now());
      setSite((was) => (was?.kind === "none" ? { kind: "unknown" } : was));
      void forgetHidden(tabId).then(run, run);
    };
    const events = [chrome.tabs.onActivated, chrome.storage.session.onChanged] as const;
    events.forEach((e) => e.addListener(run));
    chrome.tabs.onUpdated.addListener(moved);
    return () => {
      events.forEach((e) => e.removeListener(run));
      chrome.tabs.onUpdated.removeListener(moved);
    };
  }, []);
  return site;
}

export type Cues = {
  data: ExtensionCues | null;
  busy: boolean;
  /** Why the last try failed. The cues already here stay on screen when it was only the connection. */
  failure: Exclude<Failure, { why: "signed-out" }> | null;
  reload: () => void;
};
export function useCues(token: string | undefined, onSignedOut: () => void): Cues {
  const [state, setState] = useState<Omit<Cues, "reload">>({ data: null, busy: true, failure: null });
  const turn = useRef(0);
  const signedOut = useRef(onSignedOut);
  signedOut.current = onSignedOut;
  const reload = useCallback(async () => {
    if (!token) return;
    const mine = ++turn.current;
    setState((s) => ({ ...s, busy: true }));
    const r = await readCues(token);
    if (mine !== turn.current) return;
    if (r.ok) return setState({ data: r.data, busy: false, failure: null });
    if (r.why === "signed-out") {
      setState({ data: null, busy: false, failure: null });
      signedOut.current();
      return saveLink(undefined);
    }
    setState((s) => ({ data: r.why === "paused" ? null : s.data, busy: false, failure: r }));
  }, [token]);
  useEffect(() => {
    setState({ data: null, busy: true, failure: null });
    void reload();
    const back = () => document.visibilityState === "visible" && void reload();
    addEventListener("online", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      turn.current++;
      removeEventListener("online", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, [reload]);
  return { ...state, reload: () => void reload() };
}

/** The keys that open Recall: "" when none are set, null until known. Read again on return from the browser's page. */
export function useShortcut(): string | null {
  const [keys, setKeys] = useState<string | null>(null);
  useEffect(() => {
    const read = () => void shortcut().then(setKeys);
    read();
    addEventListener("focus", read);
    document.addEventListener("visibilitychange", read);
    return () => {
      removeEventListener("focus", read);
      document.removeEventListener("visibilitychange", read);
    };
  }, []);
  return keys;
}
