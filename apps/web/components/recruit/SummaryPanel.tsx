"use client";

import { Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { summariseAction } from "@/app/(recruit)/recruit/actions";
import type { Summary } from "@/lib/sourcing";

/** "Summarise for my search": on request only, because each run costs money. Shows strengths and gaps with sources. */
export function SummaryPanel({ slug, search, searched }: { slug: string; search: string; searched: boolean }) {
  const [summary, setSummary] = useState<{ summary: Summary; by: "ai" | "plain" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      setError(null);
      const result = await summariseAction(slug, search);
      if (result.ok && result.value) setSummary(result.value);
      else setError(result.ok ? "Try again in a moment." : result.error);
    });

  return (
    <section className="rc-block rc-summary" aria-labelledby="sum-title">
      <div className="rc-summary-head">
        <h2 id="sum-title">Summary{searched ? " for your search" : ""}</h2>
        <button type="button" className="sp-btn sp-btn--ghost" onClick={run} disabled={pending} aria-busy={pending}>
          <Sparkles size={16} aria-hidden="true" />
          {pending ? "Reading the profile…" : summary ? "Summarise again" : "Summarise"}
        </button>
      </div>
      {error && (
        <p className="sp-alert" role="alert">
          {error}
        </p>
      )}
      {!summary && !error && (
        <p className="rc-dim">
          A short read of this profile{searched ? " against your search" : ""}: what is relevant, and what it does not
          show.
        </p>
      )}
      {summary && (
        <div role="status">
          <p>{summary.summary.summary}</p>
          {summary.summary.strengths.length > 0 && (
            <>
              <h3>Relevant</h3>
              <ul>
                {summary.summary.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </>
          )}
          {summary.summary.gaps.length > 0 && (
            <>
              <h3>Not shown on the profile</h3>
              <ul>
                {summary.summary.gaps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </>
          )}
          <p className="rc-fine">
            {summary.by === "ai"
              ? "Written by AI from this profile only. Check it against the profile before you rely on it."
              : "Built from the profile's own words. (AI summaries are unavailable right now.)"}
          </p>
        </div>
      )}
    </section>
  );
}
