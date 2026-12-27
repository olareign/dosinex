"use client";

import { SHARE_DAYS, SHARE_PLACES, passDays, passTier, saySpace } from "@dosinex/recall";
import type { Pass } from "@dosinex/recall/admin";
import Link from "next/link";
import { useState } from "react";
import { type Currency, say } from "@/lib/money";
import { Ico, Pic } from "./pic";
import "../tiers.css";

const PICK = 30;

export function Passes({ passes, selling, sharing }: { passes: Pass[]; selling: boolean; sharing: boolean }) {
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
      <div className="pg" data-n={passes.length}>
        {passes.map((p) => {
          const tier = passTier(p.days);
          const metal = tier?.toLowerCase();
          const unit = p.days === 1 ? "day" : "days";
          const price = currency === "usd" ? p.usdCents : p.ngnKobo;
          return (
            <article
              className="tk"
              key={p.days}
              aria-label={tier ? `${tier}, ${passDays(p.days)}` : passDays(p.days)}
              data-tier={metal}
            >
              <div>
                <div className="hd">
                  <Pic className="rose" src={`/site/rose-${metal ?? 4}.svg`} alt="" />
                  <span className="tags">
                    {tier && <b>{tier}</b>}
                    {p.days === PICK && <span className="t">Our pick</span>}
                  </span>
                  <span className="d">{p.days}</span>
                  <span>{unit}</span>
                </div>
                <div className="bd">
                  <strong>{say(currency, price)}</strong>
                  <span className="m">
                    {p.days === 1 ? "For one interview" : `${say(currency, price / p.days)} a day`}
                  </span>
                  <ul>
                    <li>
                      <Ico name="mic-48" />
                      {p.practices} practices
                    </li>
                    <li>
                      <Ico name="headset-48" />
                      {p.liveHours} live hours
                    </li>
                    <li>
                      <Ico name="text-bullet-list-square-48" />
                      All your cue words
                    </li>
                    <li>
                      <Ico name="video-48" />
                      Videos up to {p.videoMinutes} min
                    </li>
                    <li>
                      <Ico name="arrow-download-48" />
                      {p.videoDownloads} video downloads
                    </li>
                    <li>
                      <Ico name="cloud-48" />
                      {saySpace(p.videoSpaceMb)} online space
                    </li>
                    {sharing && p.days === SHARE_DAYS && (
                      <li>
                        <Ico name="link-32" />
                        Share your hours with up to {SHARE_PLACES} people
                      </li>
                    )}
                  </ul>
                  {selling ? (
                    <Link className={p.days === PICK ? "b p" : "b"} href={`/plan?days=${p.days}`}>
                      Choose {tier ?? passDays(p.days)}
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
