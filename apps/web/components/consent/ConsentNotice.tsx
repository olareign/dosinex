"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { consent, tracker } from "@/lib/track";

const INSIDE = /^\/(dashboard|recruit)(\/|$)/;
const OUTSIDE = /^\/(login|forgot-password)(\/|$)/;

/** Starts Google Analytics once the visitor has said yes, and asks when they have not answered. */
export function ConsentNotice() {
  const pathname = usePathname();
  // The server cannot know the answer, so it renders nothing and the notice appears after load.
  const answer = useSyncExternalStore(consent.subscribe, consent.answer, () => "no" as const);
  useEffect(() => {
    if (answer === "yes") tracker.start();
    tracker.arrived(pathname, INSIDE, OUTSIDE);
  }, [answer, pathname]);

  // A timed test is not the place to cover the answer buttons.
  if (answer !== "none" || pathname.startsWith("/assess")) return null;
  return (
    <section className="consent" aria-labelledby="consent-title">
      <h2 id="consent-title">Your privacy</h2>
      <p>
        May we count your visit with Google Analytics? It shows us which pages help people. No advertising. Everything
        works the same if you say no. By using Dosinex you agree to our <Link href="/privacy">Privacy policy</Link> and{" "}
        <Link href="/terms">Terms of service</Link>.
      </p>
      <div className="consent-pair">
        <button type="button" data-quiet onClick={() => consent.set("no")}>
          No thanks
        </button>
        <button type="button" onClick={() => consent.set("yes")}>
          Accept
        </button>
      </div>
    </section>
  );
}

/** Asks again, so an answer can always be changed. */
export function PrivacyChoice() {
  return (
    <button type="button" className="consent-again" onClick={() => consent.set(null)}>
      Privacy choices
    </button>
  );
}
