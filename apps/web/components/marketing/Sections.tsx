import Image from "next/image";
import type { ReactNode } from "react";
import { FAQS, USE_CASES, type UseCase } from "@/content/marketing";
import { AutoSlide } from "./AutoSlide";
import { Deco, type DecoKind } from "./Deco";
import { Icon } from "./icons";
import { MarketingButton } from "./MarketingButton";

export function Section({
  children,
  tint,
  deco,
  id,
  labelledBy,
}: {
  children: ReactNode;
  tint?: boolean;
  deco?: readonly DecoKind[];
  id?: string;
  labelledBy?: string;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={tint ? "mk-section mk-section--tint" : "mk-section"}>
      {deco && <Deco kinds={deco} />}
      <div className="mk-wrap">{children}</div>
    </section>
  );
}

export function SectionHead({
  eyebrow,
  title,
  lead,
  id,
  center = true,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: string;
  id?: string;
  center?: boolean;
}) {
  return (
    <div className={center ? "mk-head mk-head--center" : "mk-head"}>
      <span className="mk-eyebrow">
        <i aria-hidden="true" /> {eyebrow}
      </span>
      <h2 id={id}>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/**
 * Top of every inner page, in the same type and spacing as the home page's opening. `eyebrow` names the page for
 * screen readers only: a label above every heading is noise for sighted readers.
 */
export function PageHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }) {
  return (
    <section className="ds-hero" aria-label={eyebrow}>
      <div className="mk-wrap ds-hero-copy">
        <h1 className="ds-display">{title}</h1>
        <p className="ds-lead">{lead}</p>
      </div>
    </section>
  );
}

export function UseCaseCard({ useCase }: { useCase: UseCase }) {
  return (
    <article className="mk-usecase mk-lift">
      <div className="mk-usecase-photo">
        <Image src={useCase.photo} alt={useCase.alt} fill sizes="(max-width: 900px) 100vw, 360px" />
        <span className="mk-usecase-who">{useCase.who}</span>
      </div>
      <div className="mk-usecase-body">
        <h3>{useCase.title}</h3>
        <p>{useCase.text}</p>
        <ul className="mk-usecase-puts">
          {useCase.puts.map((p) => (
            <li key={p}>
              <Icon name="check" size={16} />
              {p}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function UseCaseGrid({ items = USE_CASES }: { items?: readonly UseCase[] }) {
  return (
    <>
      <AutoSlide>
        <ul className="mk-cards mk-cards--3 mk-cards--stories mk-cards--swipe">
          {items.map((u) => (
            <li key={u.title}>
              <UseCaseCard useCase={u} />
            </li>
          ))}
        </ul>
      </AutoSlide>
    </>
  );
}

export function Faq() {
  return (
    <div className="mk-faq">
      {FAQS.map((f) => (
        <details key={f.q}>
          <summary>
            {f.q}
            <span aria-hidden="true">+</span>
          </summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function CtaBand() {
  return (
    <div className="mk-cta-shell">
      <section className="mk-cta" aria-labelledby="cta-title">
        <Deco kinds={["lines", "arcs"]} tone="white" />
        <div className="mk-cta-inner">
          <h2 id="cta-title">Put your work in front of the people who matter</h2>
          <p>Create your page in a few minutes. It is free, and you decide who can find you.</p>
          <MarketingButton href="/signup" onDark>
            Create your page
          </MarketingButton>
        </div>
      </section>
    </div>
  );
}
