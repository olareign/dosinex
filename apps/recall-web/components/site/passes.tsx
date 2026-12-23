"use client";

import type { RecallSettings } from "@dosinex/recall/admin";
import { useState } from "react";
import { type Currency, say } from "@/lib/money";
import { Ico, Pic } from "./pic";

/** What each pass gives. Prices come from the admin dashboard; these are fixed. */
const GIVES = [
  { live: 3, practices: 3, note: "An interview tomorrow" },
  { live: 12, practices: 8 },
  { live: 45, practices: 25, pick: true },
  { live: 120, practices: 70 },
] as const;

export function Passes({ passes }: { passes: RecallSettings["passes"] }) {
  const [currency, setCurrency] = useState<Currency>("usd");
  return (
    <>
      <div className="cur" role="group" aria-label="Currency">
        {(
          [
            ["usd", "US dollars"],
            ["ngn", "Naira"],
          ] as const
        ).map(([c, label]) => (
          <button key={c} type="button" aria-pressed={c === currency} onClick={() => setCurrency(c)}>
            {label}
          </button>
        ))}
      </div>
      <div className="pg">
        {passes.map((p, i) => {
          const gives = GIVES[i];
          const unit = p.days === 1 ? "day" : "days";
          const price = currency === "usd" ? p.usdCents : p.ngnKobo;
          return (
            <article className="tk" key={p.days} aria-label={`${p.days} ${unit}`}>
              <div>
                <div className="hd">
                  <Pic className="rose" src={`/site/rose-${i + 1}.svg`} alt="" />
                  {"pick" in gives && <span className="t">Our pick</span>}
                  <span className="d">{p.days}</span>
                  <span>{unit}</span>
                </div>
                <div className="bd">
                  <strong>{say(currency, price)}</strong>
                  <span className="m">{"note" in gives ? gives.note : `${say(currency, price / p.days)} a day`}</span>
                  <ul>
                    <li>
                      <Ico name="mic-48" />
                      {gives.practices} practices
                    </li>
                    <li>
                      <Ico name="headset-48" />
                      {gives.live} live hours
                    </li>
                    <li>
                      <Ico name="text-bullet-list-square-48" />
                      All your cue words
                    </li>
                    <li>
                      <Ico name="video-48" />
                      Video recorder
                    </li>
                  </ul>
                  <button type="button" className="b" disabled>
                    On sale soon
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
