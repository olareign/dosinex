"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatNaira } from "@/content/billing";
import { buckets, count, dollars, scale, shortNaira } from "./figures";

/**
 * Bars over time. Point at a bar, or focus the chart and use the arrow keys, to read it; the same numbers are in a
 * table underneath, so nothing depends on seeing or hovering the picture.
 */
export function BarChart({
  title,
  byDay,
  today,
  unit,
  empty,
}: {
  title: string;
  byDay: number[];
  today: string;
  unit: "count" | "dollars" | "naira";
  empty: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const bars = buckets(byDay, today);
  const peak = Math.max(...bars.map((b) => b.value));
  if (!peak) return <p className="ad-empty adr-empty">{empty}</p>;

  // Whole things have no halves on the axis; money is drawn in dollars or naira.
  const size = { dollars: 1_000_000, naira: 100, count: 1 }[unit];
  const { top, step } = unit === "count" && peak < 4 ? { top: 4, step: 1 } : scale(peak / size);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const axis = (v: number) =>
    unit === "count" ? count(v) : unit === "naira" ? shortNaira(v) : `$${v.toFixed(step < 1 ? 2 : 0)}`;
  const read = (v: number) => (unit === "count" ? count(v) : unit === "naira" ? formatNaira(v) : dollars(v));
  const every = Math.ceil(bars.length / 5);
  const shown = at === null ? null : bars[at];

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * bars.length);
    setAt(i >= 0 && i < bars.length ? i : null);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setAt(null);
    const move = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!move) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(bars.length - 1, (i ?? bars.length) + move)));
  };

  return (
    <>
      <div
        className="adr-chart"
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use the left and right arrow keys to read each value.`}
        onKeyDown={key}
        onBlur={() => setAt(null)}
      >
        <div className="adr-axis" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>
              {axis(t)}
            </span>
          ))}
        </div>
        <div className="adr-plot" aria-hidden="true" onPointerMove={point} onPointerLeave={() => setAt(null)}>
          {ticks.map((t) => (
            <hr key={t} style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          <div className="adr-bars" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
            {bars.map((b, i) => (
              <div key={b.label} data-on={i === at || undefined}>
                {b.value > 0 && <i style={{ height: `${(b.value / size / top) * 100}%` }} />}
                {(bars.length - 1 - i) % every === 0 && (
                  <em data-extra={(bars.length - 1 - i) % (every * 2) !== 0 || undefined}>{b.short}</em>
                )}
              </div>
            ))}
          </div>
          {shown && (
            <div
              className="adr-tip"
              data-end={at! >= bars.length / 2 || undefined}
              style={{ "--x": (at! + 0.5) / bars.length } as React.CSSProperties}
            >
              <span>{shown.label}</span>
              <b>{read(shown.value)}</b>
            </div>
          )}
        </div>
      </div>
      <p className="sp-visually-hidden" aria-live="polite">
        {shown && `${shown.label}: ${read(shown.value)}`}
      </p>
      <details className="adr-table">
        <summary>See the numbers</summary>
        <div>
          <table>
            <thead>
              <tr>
                <th scope="col">{byDay.length > 31 ? "Week" : "Day"}</th>
                <th scope="col">{title}</th>
              </tr>
            </thead>
            <tbody>
              {[...bars].reverse().map((b) => (
                <tr key={b.label}>
                  <td>{b.label}</td>
                  <td>{read(b.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
