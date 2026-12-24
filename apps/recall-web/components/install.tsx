"use client";

import { Download } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

type Offer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
// The browser offers once, early, on whichever page is open. It is kept here until someone asks for it.
let offer: Offer | null = null;
const told = new Set<() => void>();
const keep = (o: Offer | null) => {
  offer = o;
  told.forEach((f) => f());
};

/** On every page: sets up the offline page and keeps the browser's offer to install. */
export function AppReady() {
  useEffect(() => {
    // Without it Recall works the same, but cannot say "You are offline" by itself.
    navigator.serviceWorker?.register("/sw.js").catch((err: unknown) => console.warn("[app]", err));
    const offered = (e: Event) => {
      e.preventDefault();
      keep(e as Offer);
    };
    const done = () => keep(null);
    addEventListener("beforeinstallprompt", offered);
    addEventListener("appinstalled", done);
    return () => {
      removeEventListener("beforeinstallprompt", offered);
      removeEventListener("appinstalled", done);
    };
  }, []);
  return null;
}

type Way = "installed" | "offer" | "iphone" | "menu";
const which = (): Way => {
  if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone)
    return "installed";
  if (offer) return "offer";
  return /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    ? "iphone"
    : "menu";
};
const watch = (f: () => void) => {
  told.add(f);
  return () => void told.delete(f);
};
const HOW: Record<Way, string> = {
  installed: "You are using the Recall app.",
  offer: "Recall gets its own window and icon, so it is easy to keep beside a call.",
  iphone: "Open Recall in Safari, tap Share, then Add to Home Screen.",
  menu: "In Chrome or Edge, open the browser menu and choose Install. In Safari on a Mac, choose File, then Add to Dock.",
};
export function InstallCard() {
  const way = useSyncExternalStore(watch, which, () => "menu" as const);
  return (
    <section className="card stack" aria-labelledby="install">
      <h2 id="install">Recall as an app</h2>
      <p className="mut">{HOW[way]}</p>
      {way === "offer" && (
        <button
          type="button"
          className="btn"
          style={{ justifySelf: "start" }}
          onClick={async () => {
            const o = offer!;
            await o.prompt();
            // One offer can be used once, whatever the answer.
            await o.userChoice;
            keep(null);
          }}
        >
          <Download size={17} aria-hidden /> Install Recall
        </button>
      )}
    </section>
  );
}
