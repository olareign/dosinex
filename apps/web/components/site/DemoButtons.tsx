"use client";

import { Briefcase, UserRound } from "lucide-react";
import { useActionState } from "react";
import { enterDemo, type DemoState } from "@/lib/demo-actions";

/**
 * One tap into the real product with sample data, as either side. Used on the sign-in screen and on the public site.
 * The button that was pressed says what is happening while the demo opens. `plain` is the compact pair used under the
 * sign-in form: two outlined buttons side by side, with no description.
 */
export function DemoButtons({ intro, plain = false }: { intro?: string; plain?: boolean }) {
  const [state, action, pending] = useActionState<DemoState, FormData>(enterDemo, {});
  return (
    <div className="ds-demo" id="explore">
      {intro && <p className="au-lead">{intro}</p>}
      {state.error && (
        <p className="sp-alert" role="alert">
          {state.error}
        </p>
      )}
      <form action={action} className={plain ? "ds-demo-buttons ds-demo-buttons--plain" : "ds-demo-buttons"}>
        <button type="submit" name="kind" value="professional" className="ds-demo-btn" disabled={pending}>
          <UserRound size={20} strokeWidth={1.8} aria-hidden="true" />
          <b>As a professional</b>
          {!plain && <span>Page, CV, tailoring</span>}
        </button>
        <button type="submit" name="kind" value="recruiter" className="ds-demo-btn" disabled={pending}>
          <Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />
          <b>{plain ? "As a recruiter" : "As a hiring team"}</b>
          {!plain && <span>Search, shortlist, message</span>}
        </button>
      </form>
      {pending && (
        <p className="sp-note" role="status">
          Opening the demo…
        </p>
      )}
    </div>
  );
}
