"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { accept, hasConsent, subscribe } from "./consent";

/** Asks each browser to accept the privacy policy and terms. It does not block the page. */
export function ConsentNotice({ version }: Readonly<{ version: string }>) {
  const pathname = usePathname();
  // The server cannot know the answer, so it renders nothing and the notice appears after load.
  const accepted = useSyncExternalStore(
    subscribe,
    () => hasConsent(version),
    () => true,
  );

  // A timed test is not the place to cover the answer buttons.
  if (accepted || pathname.startsWith("/assess")) return null;
  return (
    <section className="consent" aria-labelledby="consent-title">
      <h2 id="consent-title">Your privacy</h2>
      <p>
        We only store what Dosinex needs to work: your sign-in, security and your theme choice. No advertising or
        tracking. By tapping Accept you agree to our <Link href="/privacy">Privacy policy</Link> and{" "}
        <Link href="/terms">Terms of service</Link>.
      </p>
      <button type="button" onClick={() => accept(version)}>
        Accept
      </button>
    </section>
  );
}
