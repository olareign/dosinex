"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Loads Cloudflare's script once for the whole app. */
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
  if (existing) return new Promise((done) => existing.addEventListener("load", () => done(), { once: true }));
  return new Promise((done, fail) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => done();
    s.onerror = () => fail(new Error("Turnstile script failed to load"));
    document.head.appendChild(s);
  });
}

/**
 * Cloudflare's "are you human" check inside a form. It adds a hidden `cf-turnstile-response` field the server checks.
 * Renders nothing when no site key is configured (the server check is off then too). `resetKey` changes after a failed
 * submit, so a fresh token is fetched (each token works once).
 */
export function Turnstile({ siteKey, resetKey }: { siteKey?: string; resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  useEffect(() => {
    if (!siteKey || !box.current) return;
    let gone = false;
    loadScript()
      .then(() => {
        if (gone || !box.current || !window.turnstile) return;
        id.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          theme: document.documentElement.dataset.theme === "blueprint" ? "dark" : "light",
          size: "flexible",
          "response-field-name": "cf-turnstile-response",
        });
      })
      .catch((err: unknown) => console.error("[turnstile]", err instanceof Error ? err.message : err));
    return () => {
      gone = true;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [siteKey]);
  useEffect(() => {
    if (id.current && window.turnstile) window.turnstile.reset(id.current);
  }, [resetKey]);
  if (!siteKey) return null;
  return <div ref={box} className="sp-turnstile" aria-label="Check that you are human" />;
}
