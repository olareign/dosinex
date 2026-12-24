"use client";

import { PASS_GIVES } from "@dosinex/recall";
import type { RecallSettings } from "@dosinex/recall/admin";
import Link from "next/link";
import { useState } from "react";
import { type Currency, say } from "@/lib/money";
import { Ico, Pic } from "./pic";

const PICK = 30;

export function Passes({ passes, selling }: { passes: RecallSettings["passes"]; selling: boolean }) {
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
          const gives = PASS_GIVES[p.days];
          const unit = p.days === 1 ? "day" : "days";
          const price = currency === "usd" ? p.usdCents : p.ngnKobo;
          return (
            <article className="tk" key={p.days} aria-label={`${p.days} ${unit}`}>
              <div>
                <div className="hd">
                  <Pic className="rose" src={`/site/rose-${i + 1}.svg`} alt="" />
                  {p.days === PICK && <span className="t">Our pick</span>}
                  <span className="d">{p.days}</span>
                  <span>{unit}</span>
                </div>
                <div className="bd">
                  <strong>{say(currency, price)}</strong>
                  <span className="m">
                    {p.days === 1 ? "An interview tomorrow" : `${say(currency, price / p.days)} a day`}
                  </span>
                  <ul>
                    <li>
                      <Ico name="mic-48" />
                      {gives.practices} practices
                    </li>
                    <li>
                      <Ico name="headset-48" />
                      {gives.liveHours} live hours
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
                  {selling ? (
                    <Link className={p.days === PICK ? "b p" : "b"} href={`/plan?days=${p.days}`}>
                      Choose {p.days} {unit}
                    </Link>
                  ) : (
                    <button type="button" className="b" disabled>
                      On sale soon
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
