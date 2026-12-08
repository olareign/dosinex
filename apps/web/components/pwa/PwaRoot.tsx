"use client";

import { useEffect, useSyncExternalStore } from "react";
import "./store";

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** Registers the service worker and says so when the connection drops. */
export function PwaRoot() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch((err: unknown) => {
      console.error("[pwa] service worker not registered:", err);
    });
  }, []);

  if (online) return null;
  return (
    <p className="pwa-offline" role="status">
      You&apos;re offline. Changes can&apos;t be saved until you reconnect.
    </p>
  );
}
