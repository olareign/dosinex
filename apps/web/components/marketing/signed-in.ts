"use client";

import { useEffect, useState } from "react";

/** Auth.js answers `null` when nobody is signed in. */
export function hasSession(body: unknown): boolean {
  return typeof body === "object" && body !== null && "user" in body && Boolean(body.user);
}

/**
 * Asked from the browser so the public pages stay cacheable. Starts as signed out, which is what most visitors are, and
 * stays that way if the question can't be answered. `/dashboard` itself still checks on the server.
 */
export function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/session", { cache: "no-store", signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => setSignedIn(hasSession(body)))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) console.error("[header] sign-in state unavailable:", err);
      });
    return () => controller.abort();
  }, []);
  return signedIn;
}
