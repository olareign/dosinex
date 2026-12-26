"use client";

import type { InviteView } from "@dosinex/recall/install";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId, useSyncExternalStore } from "react";
import { app } from "./store";

/** Nobody is interrupted during an assessment or a payment. */
const BUSY = /^\/(dashboard|recruit)\/billing(\/|$)|^\/dashboard\/assessments\/./;
/** Where the invitation may come by itself. `on` is the admin's switch. */
export function InviteHere({ on }: { on: boolean }) {
  const path = usePathname();
  useEffect(() => {
    app.allow(on && !BUSY.test(path));
    return () => app.allow(false);
  }, [on, path]);
  return null;
}

/** Dosinex has no app to download, so it is never offered one. */
const LINE: Record<Exclude<InviteView, "hidden" | "desktop">, string> = {
  offer: "Opens in one tap, straight to your dashboard.",
  iphone: "Two taps on an iPhone or iPad:",
  android: "Two taps on your phone:",
  menu: "Your browser does this from its own menu:",
};

export function GetAppCard() {
  const view = useSyncExternalStore(app.subscribe, app.view, (): InviteView => "hidden");
  const title = useId();
  if (view === "hidden" || view === "desktop") return null;
  return (
    <aside className="getapp" aria-labelledby={title} data-asked={app.asked() || undefined}>
      <div>
        <Image className="face" src="/brand/app-192.png?v=2" alt="" width={48} height={48} unoptimized />
        <div>
          <h2 id={title}>Keep Dosinex one tap away</h2>
          <p>{LINE[view]}</p>
        </div>
      </div>
      {view === "iphone" && (
        <ol>
          <li>
            Open Dosinex in Safari and tap <strong>Share</strong> (it may be under •••)
          </li>
          <li>
            Tap <strong>Add to Home Screen</strong>
          </li>
        </ol>
      )}
      {view === "android" && (
        <ol>
          <li>
            Open Dosinex in Chrome and tap its menu, <strong>⋮</strong>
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
          <button type="button" className="sp-btn sp-btn--primary" onClick={() => void app.install()}>
            Get the app
          </button>
        )}
        <button type="button" className="sp-btn sp-btn--ghost" onClick={app.close}>
          {view === "offer" ? "Not now" : "Got it"}
        </button>
      </div>
    </aside>
  );
}

/** Always there for someone who wants the app, and gone once they have it. */
export function GetApp({
  className,
  role,
  onAsk,
  children = "Get the app",
}: {
  className?: string;
  role?: string;
  /** Runs first, such as closing the menu it sits in. */
  onAsk?: () => void;
  children?: ReactNode;
}) {
  const have = useSyncExternalStore(app.subscribe, app.installed, () => false);
  if (have) return null;
  return (
    <button
      type="button"
      className={className}
      role={role}
      title="Get the app"
      onClick={() => {
        onAsk?.();
        app.ask();
      }}
    >
      {children}
    </button>
  );
}
