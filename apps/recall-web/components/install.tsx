"use client";

import { type InviteView, makeInstall } from "@dosinex/recall/install";
import { Download } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useSyncExternalStore } from "react";
import { desktopApp } from "@/lib/ears";

export const app = makeInstall(
  async (report) => {
    const res = await fetch("/api/app", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    });
    return res.ok;
  },
  () => desktopApp() !== undefined,
);

/** On every page: sets up the offline page, and says once that this device has the app. */
export function AppReady() {
  useEffect(() => {
    // Without it Recall works the same, but cannot say "You are offline" by itself.
    navigator.serviceWorker?.register("/sw.js").catch((err: unknown) => console.warn("[app]", err));
    void app.report();
  }, []);
  return null;
}

/** Nobody is interrupted during a call, a practice, a recording or a payment, or where every app is already listed. */
const BUSY = /^\/(live|practice)\/.|^\/(record|plan|apps|get|quick)(\/|$)/;
/** The page with every app, inside Recall or outside it. */
const everyApp = (path: string) => (/^\/(pricing|get)?$/.test(path) ? "/get" : "/apps");
/** Where the invitation may come by itself. `on` and `desktop` are the admin's switches. */
export function InviteHere({ on, desktop }: { on: boolean; desktop: boolean }) {
  const path = usePathname();
  useEffect(() => {
    app.allow(on && !BUSY.test(path), desktop);
    return () => app.allow(false, desktop);
  }, [on, desktop, path]);
  return null;
}

const useView = () => useSyncExternalStore(app.subscribe, app.view, (): InviteView => "hidden");
const LINE: Record<Exclude<InviteView, "hidden">, string> = {
  offer: "You can open it from there when a call starts.",
  iphone: "Two taps on an iPhone or iPad:",
  android: "Two taps on your phone:",
  menu: "Your browser does this from its own menu:",
  desktop: "Hears a call in any app, and keeps your answers on a small card above it.",
};

export function GetAppCard() {
  const view = useView();
  const title = useId();
  const path = usePathname();
  if (view === "hidden") return null;
  return (
    <aside className="getapp" aria-labelledby={title}>
      <div>
        <Image className="face" src="/icons/icon-192.png" alt="" width={48} height={48} unoptimized />
        <div>
          <h2 id={title}>{view === "desktop" ? "Recall for your computer" : "Put Recall on your home screen"}</h2>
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
        {view === "desktop" && (
          <Link className="btn primary" href={everyApp(path)}>
            See the app
          </Link>
        )}
        {view === "offer" && (
          <button type="button" className="btn primary" onClick={() => void app.install()}>
            Get the app
          </button>
        )}
        <button type="button" className="btn" onClick={app.close}>
          {view === "offer" || view === "desktop" ? "Not now" : "Got it"}
        </button>
      </div>
    </aside>
  );
}

/**
 * Always there for someone who wants the app. A phone that has it does not need it again. A computer has several apps to
 * choose from and gets new versions there, so it always opens the page that lists them. `phoneOnly`: for that page itself.
 */
export function GetApp({
  className,
  phoneOnly,
  children,
}: {
  className?: string;
  phoneOnly?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const have = useSyncExternalStore(app.subscribe, app.installed, () => false);
  const computer = useSyncExternalStore(
    app.subscribe,
    () => app.device() === "computer",
    () => true,
  );
  if ((have && !computer) || (phoneOnly && computer)) return null;
  return (
    <button
      type="button"
      className={className}
      title="Get the app"
      onClick={() => (computer ? router.push(everyApp(path)) : app.ask())}
    >
      {children ?? "Get the app"}
    </button>
  );
}

export function InstallCard() {
  return (
    <section className="card stack" aria-labelledby="install">
      <h2 id="install">Recall on your devices</h2>
      <p className="mut">The desktop app and your phone, with the steps for each.</p>
      <div>
        <Link className="btn" href="/apps">
          <Download size={17} aria-hidden /> Get the apps
        </Link>
      </div>
    </section>
  );
}
