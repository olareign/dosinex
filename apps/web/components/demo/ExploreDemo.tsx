"use client";

import { Briefcase, UserRound } from "lucide-react";
import { useActionState } from "react";
import { enterDemo, type DemoState } from "@/lib/demo-actions";

/** "Explore Dosinex": one tap into the real product with made-up data, as either side. No sign-up, no password. */
export function ExploreDemo() {
  const [state, action, pending] = useActionState<DemoState, FormData>(enterDemo, {});
  return (
    <section className="demo-explore" aria-labelledby="demo-title">
      <h2 id="demo-title">Explore Dosinex</h2>
      <p>Try it with sample data, no sign-up. Nothing you do there is sent to anyone.</p>
      {state.error && (
        <p className="sp-alert" role="alert">
          {state.error}
        </p>
      )}
      <form action={action} className="demo-buttons">
        <button type="submit" name="kind" value="professional" className="sp-btn sp-btn--ghost" disabled={pending}>
          <UserRound size={18} aria-hidden="true" />
          As a professional
        </button>
        <button type="submit" name="kind" value="recruiter" className="sp-btn sp-btn--ghost" disabled={pending}>
          <Briefcase size={18} aria-hidden="true" />
          As a recruiter
        </button>
      </form>
      {pending && (
        <p className="sp-note" role="status">
          Opening the demo…
        </p>
      )}
    </section>
  );
}
