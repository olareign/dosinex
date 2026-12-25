"use client";

import { type InviteView, makeInstall } from "@dosinex/recall/install";
import { Download } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId, useSyncExternalStore } from "react";

export const app = makeInstall(async (report) => {
  const res = await fetch("/api/app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
  });
  return res.ok;
});

/** On every page: sets up the offline page, and says once that this device has the app. */
export function AppReady() {
  useEffect(() => {
    // Without it Recall works the same, but cannot say "You are offline" by itself.
    navigator.serviceWorker?.register("/sw.js").catch((err: unknown) => console.warn("[app]", err));
    void app.report();
  }, []);
  return null;
}

/** Nobody is interrupted during a call, a practice, a recording or a payment. */
const BUSY = /^\/(live|practice)\/.|^\/(record|plan)(\/|$)/;
/** Where the invitation may come by itself. `on` is the admin's switch. */
export function InviteHere({ on }: { on: boolean }) {
  const path = usePathname();
  useEffect(() => {
    app.allow(on && !BUSY.test(path));
    return () => app.allow(false);
  }, [on, path]);
  return null;
}

const useView = () => useSyncExternalStore(app.subscribe, app.view, (): InviteView => "hidden");
const LINE: Record<Exclude<InviteView, "hidden">, string> = {
  offer: "Opens in one tap, ready the moment a call starts.",
  iphone: "Two taps on an iPhone or iPad:",
  android: "Two taps on your phone:",
  menu: "Your browser does this from its own menu:",
};

export function GetAppCard() {
  const view = useView();
  const title = useId();
  if (view === "hidden") return null;
  return (
    <aside className="getapp" aria-labelledby={title}>
      <div>
        <Image className="face" src="/icons/icon-192.png" alt="" width={48} height={48} unoptimized />
        <div>
          <h2 id={title}>Keep Recall one tap away</h2>
          <p>{LINE[view]}</p>
        </div>
      </div>
      {view === "iphone" && (
        <ol>
          <li>
            Open Recall in Safari and tap <strong>Share</strong> (it may be under •••)
          </li>
          <li>
            Tap <strong>Add to Home Screen</strong>
          </li>
        </ol>
      )}
      {view === "android" && (
        <ol>
          <li>
            Open Recall in Chrome and tap its menu, <strong>⋮</strong>
          </li>
          <li>
            Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>
          </li>
        </ol>
      )}
      {view === "menu" && (
        <ol>
          <li>
            In Chrome or Edge, choose <strong>Install</strong>
          </li>
          <li>
            In Safari on a Mac, choose File, then <strong>Add to Dock</strong>
          </li>
        </ol>
      )}
      <div className="pair">
        {view === "offer" && (
          <button type="button" className="btn primary" onClick={() => void app.install()}>
            Get the app
          </button>
        )}
        <button type="button" className="btn" onClick={app.close}>
          {view === "offer" ? "Not now" : "Got it"}
        </button>
      </div>
    </aside>
  );
}

/** Always there for someone who wants the app, and gone once they have it. */
export function GetApp({ className, children }: { className?: string; children?: ReactNode }) {
  const have = useSyncExternalStore(app.subscribe, app.installed, () => false);
  if (have) return null;
  return (
    <button type="button" className={className} title="Get the app" onClick={app.ask}>
      {children ?? "Get the app"}
    </button>
  );
}

export function InstallCard() {
  const have = useSyncExternalStore(app.subscribe, app.installed, () => false);
  return (
    <section className="card stack" aria-labelledby="install">
      <h2 id="install">Recall as an app</h2>
      <p className="mut">
        {have
          ? "You have the Recall app on this device."
          : "Recall gets its own window and icon, so it is easy to keep beside a call."}
      </p>
      <div>
        <GetApp className="btn">
          <Download size={17} aria-hidden /> Get the app
        </GetApp>
      </div>
    </section>
  );
}
