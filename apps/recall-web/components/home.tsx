"use client";

import type { Home } from "@dosinex/recall";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { weeksOf } from "@/lib/month";
import { Day } from "./ui";

/** Average parts covered in each practice. Each point opens its practice and says its numbers on hover or focus. */
export function Trend({ points }: { points: Home["parts"] }) {
  const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
  const y = (n: number) => 100 - (n / 4) * 100;
  const line = points.map((p, i) => `${x(i)},${y(p.average)}`).join(" L");
  return (
    <div className="trend">
      <ul className="scale" aria-hidden>
        {[4, 3, 2, 1, 0].map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <div className="plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {[0, 25, 50, 75, 100].map((n) => (
            <path key={n} className="grid" d={`M0,${n} H100`} />
          ))}
          {points.length > 1 && (
            <>
              <path className="under" d={`M0,100 L${line} L100,100 Z`} />
              <path className="ln" d={`M${line}`} />
            </>
          )}
        </svg>
        <ol>
          {points.map((p, i) => (
            <li key={p.practiceId} style={{ left: `${x(i)}%` }}>
              <Link
                href={`/practice/${p.practiceId}`}
                className={`pt ${i === points.length - 1 ? "last" : ""}`}
                style={{ top: `${y(p.average)}%` }}
                aria-label={`${p.jobTitle}: ${p.average} of 4`}
              >
                <span className={`tip ${x(i) < 15 ? "l" : x(i) > 85 ? "r" : ""} ${p.average > 3 ? "under" : ""}`}>
                  <b>{p.average} of 4</b>
                  <span>{p.jobTitle}</span>
                </span>
              </Link>
              <span className={`when ${i % Math.ceil(points.length / 6) ? "skip" : ""}`}>
                <Day at={p.createdAt} />
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const never = () => () => {};
/** This month, with the days that had a practice filled in. Drawn in the browser, which knows the reader's day. */
export function PracticeDays({ at }: { at: string[] }) {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  if (!ready) return <div className="month" style={{ minHeight: 262 }} />;
  const now = new Date();
  const done = new Set(at.map((t) => new Date(t).toDateString()));
  const weeks = weeksOf(now.getFullYear(), now.getMonth());
  const count = weeks.flat().filter((d) => d.getMonth() === now.getMonth() && done.has(d.toDateString())).length;
  return (
    <div className="month">
      <div className="row">
        <h2 id="days">{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(now)}</h2>
        <span className="mut small">
          {count} {count === 1 ? "day" : "days"} practised
        </span>
      </div>
      <table aria-labelledby="days">
        <thead>
          <tr>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <th key={d} scope="col">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]!.toDateString()}>
              {week.map((d) => {
                const today = d.toDateString() === now.toDateString();
                const on = done.has(d.toDateString());
                return (
                  <td key={d.toDateString()} aria-current={today ? "date" : undefined}>
                    <span
                      className={`${on ? "on" : ""} ${today ? "now" : ""} ${d.getMonth() === now.getMonth() ? "" : "out"}`}
                    >
                      {d.getDate()}
                      {on && <span className="sr">, practised</span>}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
