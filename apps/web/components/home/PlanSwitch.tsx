"use client";

import { useEffect, useState, type ReactNode } from "react";

type Side = "professionals" | "recruiters";
/** The footer's "Recruiter plan" link ends in this, so it opens on the recruiters' side. */
const RECRUITER_HASH = "#hiring";

/** One place for both price lists: choose who you are and the cards change over. Both are in the page from the start. */
export function PlanSwitch({ professionals, recruiters }: Record<Side, ReactNode>) {
  const [side, setSide] = useState<Side>("professionals");
  useEffect(() => {
    const follow = () => {
      if (window.location.hash === RECRUITER_HASH) setSide("recruiters");
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  const choice = (value: Side, label: string) => (
    <label>
      <input type="radio" name="plans-for" value={value} checked={side === value} onChange={() => setSide(value)} />
      <span>{label}</span>
    </label>
  );
  return (
    <div className="hm-plans-all" id={RECRUITER_HASH.slice(1)}>
      <fieldset className="hm-switch" data-side={side}>
        <legend className="sp-visually-hidden">Show plans for</legend>
        {choice("professionals", "Professionals")}
        {choice("recruiters", "Recruiters")}
      </fieldset>
      <div className="hm-panels">
        <div className="hm-panel" data-side="professionals" data-on={side === "professionals"}>
          {professionals}
        </div>
        <div className="hm-panel" data-side="recruiters" data-on={side === "recruiters"}>
          {recruiters}
        </div>
      </div>
    </div>
  );
}
