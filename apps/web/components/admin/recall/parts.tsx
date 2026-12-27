import type { PersonStatus, Range } from "@dosinex/recall/admin";
import { RANGES } from "@dosinex/recall/admin";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PassTier } from "@dosinex/recall";
import { Chip } from "@/components/admin/badges";
import type { RecallProblem } from "@/lib/recall-admin";
import { compared, PERSON_LABEL, RANGE_LABEL } from "./figures";

export const PersonTag = ({ status }: { status: PersonStatus }) => (
  <Chip tone={PERSON_LABEL[status].tone}>{PERSON_LABEL[status].label}</Chip>
);

/** The colour of the pass someone has. */
export const TierTag = ({ tier }: { tier: PassTier }) => (
  <span className="adr-tier" data-tier={tier.toLowerCase()}>
    {tier}
  </span>
);

export function Head({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className={children ? "ad-head ad-head--row" : "ad-head"}>
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children && <div className="ad-head-actions">{children}</div>}
    </header>
  );
}

export function RangeSwitch({ path, range }: { path: string; range: Range }) {
  return (
    <nav className="adr-range" aria-label="Period">
      {RANGES.map((d) => (
        <Link key={d} href={`${path}?days=${d}`} aria-current={d === range ? "true" : undefined} scroll={false}>
          {RANGE_LABEL[d]}
        </Link>
      ))}
    </nav>
  );
}

export type KpiCard = {
  label: string;
  value: string;
  note: ReactNode;
  tone?: "red" | "amber" | "green";
  href?: string;
};
export function Kpis({ cards }: { cards: KpiCard[] }) {
  return (
    <ul className="ad-kpis" style={{ "--n": cards.length } as React.CSSProperties}>
      {cards.map((k) => {
        const inner = (
          <>
            <span>{k.label}</span>
            <b>{k.value}</b>
            <small>{k.note}</small>
          </>
        );
        return (
          <li key={k.label} className={k.tone && `ad-kpi--${k.tone}`}>
            {k.href ? (
              <Link href={k.href} className="ad-kpi">
                {inner}
              </Link>
            ) : (
              <div className="ad-kpi">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
/** More use is good news; more cost is neither, so it says the change without a colour. */
export function Change({ now, before, range, plain }: { now: number; before: number; range: Range; plain?: boolean }) {
  const c = compared(now, before, range);
  return <span className={plain || c.tone === "same" ? undefined : `adr-${c.tone}`}>{c.text}</span>;
}

export function Panel({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="ad-card ad-panel" aria-label={title}>
      <header>
        <h2>{title}</h2>
        {side}
      </header>
      {children}
    </section>
  );
}
export function Line({ title, note, end, href }: { title: string; note: ReactNode; end?: ReactNode; href?: string }) {
  const inner = (
    <>
      <span className="ad-line-text">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      {end}
    </>
  );
  return href ? (
    <Link href={href} className="ad-line">
      {inner}
    </Link>
  ) : (
    <div className="ad-line">{inner}</div>
  );
}

/** Shown in place of a page's figures when Recall could not be asked. The rest of the console keeps working. */
export function RecallAway({ problem, retry }: { problem: RecallProblem; retry: string }) {
  return (
    <section className="ad-card ad-oops" role="alert">
      <h2>{problem.kind === "not_set_up" ? "Recall is not connected" : "Recall did not answer"}</h2>
      <p>{problem.message}</p>
      <div className="ad-inline">
        {/* A plain link loads the page again from the server. */}
        <a href={retry} className="sp-btn sp-btn--primary">
          Try again
        </a>
      </div>
    </section>
  );
}
