"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import type { InstallState } from "./install";
import { dismiss, install, snapshot, subscribe } from "./store";

const onServer = (): InstallState => "hidden";

export function InstallApp() {
  const state = useSyncExternalStore(subscribe, snapshot, onServer);
  if (state === "hidden") return null;
  return (
    <aside className="pwa-card" aria-label="Install Dosinex">
      <Image src="/brand/dosinex-mark.svg" alt="" width={36} height={36} />
      <div className="pwa-text">
        <strong>Keep Dosinex on your home screen</strong>
        <span>
          {state === "ios"
            ? "Tap the Share button in your browser, then Add to Home Screen."
            : "Opens like an app, straight to your dashboard."}
        </span>
      </div>
      <div className="pwa-actions">
        {state === "prompt" && (
          <button type="button" className="sp-btn sp-btn--primary" onClick={() => void install()}>
            Install
          </button>
        )}
        <button type="button" className="sp-btn sp-btn--ghost" onClick={dismiss}>
          {state === "ios" ? "Got it" : "Not now"}
        </button>
      </div>
    </aside>
  );
}
