"use client";

import { useEffect, useRef, useState } from "react";
import type { TurnstileAction } from "@/lib/turnstile-actions";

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
 * Renders nothing when no site key is configured (the server check is off then too). `action` names the form, and the
 * server refuses a token made for another one. `resetKey` changes after a failed submit, so a fresh token is fetched
 * (each token works once). The box is drawn again when the person switches between light and dark.
 */
export function Turnstile({
  siteKey,
  action,
  resetKey,
}: {
  siteKey?: string;
  action: TurnstileAction;
  resetKey?: unknown;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    const clear = () => {
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
    const draw = () => {
      if (gone || !box.current || !window.turnstile) return;
      clear();
      id.current = window.turnstile.render(box.current, {
        sitekey: siteKey,
        action,
        theme: document.documentElement.dataset.theme === "blueprint" ? "dark" : "light",
        size: "flexible",
        "response-field-name": "cf-turnstile-response",
      });
    };
    loadScript()
      .then(draw)
      .catch((err: unknown) => {
        console.error("[turnstile]", err instanceof Error ? err.message : err);
        if (!gone) setBlocked(true);
      });
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      gone = true;
      theme.disconnect();
      clear();
    };
  }, [siteKey, action]);
  useEffect(() => {
    if (id.current && window.turnstile) window.turnstile.reset(id.current);
  }, [resetKey]);
  if (!siteKey) return null;
  if (blocked)
    return (
      <p className="sp-alert" role="alert">
        The check that you are human did not load. Turn off any ad blocker for this page, then refresh it.
      </p>
    );
  return <div ref={box} className="sp-turnstile" role="group" aria-label="Check that you are human" />;
}
