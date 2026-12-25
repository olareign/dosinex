"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { consent, tracker } from "@/lib/track";

const DOSINEX = "https://dosinex.com";
/** Nobody is asked during a call, a practice or a recording, or while they connect another app. */
const BUSY = /^\/(live|practice)\/.|^\/(record|connect|connect-extension)(\/|$)/;

/** Starts Google Analytics once the visitor has said yes, and asks when they have not answered. */
export function ConsentNotice() {
  const path = usePathname();
  // The server cannot know the answer, so it draws nothing and the notice comes after load.
  const answer = useSyncExternalStore(consent.subscribe, consent.answer, () => "no" as const);
  useEffect(() => {
    if (answer === "yes") tracker.start();
  }, [answer]);
  if (answer !== "none" || BUSY.test(path)) return null;
  return (
    <section className="consent" aria-labelledby="consent-title">
      <h2 id="consent-title">Your privacy</h2>
      <p>
        May we count your visit with Google Analytics? It shows us which pages help people. No advertising, and never
        what you write or say. Everything works the same if you say no. By using Recall you agree to our{" "}
        <a href={`${DOSINEX}/privacy`}>Privacy policy</a> and <a href={`${DOSINEX}/terms`}>Terms of service</a>.
      </p>
      <div className="pair">
        <button className="btn" type="button" onClick={() => consent.set("no")}>
          No thanks
        </button>
        <button className="btn primary" type="button" onClick={() => consent.set("yes")}>
          Accept
        </button>
      </div>
    </section>
  );
}

/** Asks again, so an answer can always be changed. */
export const PrivacyChoice = () => (
  <button type="button" className="again" onClick={() => consent.set(null)}>
    Privacy choices
  </button>
);
