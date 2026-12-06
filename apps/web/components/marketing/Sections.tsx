import Image from "next/image";
import type { ReactNode } from "react";
import { AUDIENCE, CTA, FAQS, FEATURES, USE_CASES, type UseCase } from "@/content/marketing";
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

/** Top of every inner page. */
export function PageHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }) {
  return (
    <section className="mk-pagehead">
      <Deco kinds={["dots", "arcs", "blob"]} />
      <div className="mk-wrap">
        <span className="mk-eyebrow">
          <i aria-hidden="true" /> {eyebrow}
        </span>
        <h1>{title}</h1>
        <p>{lead}</p>
      </div>
    </section>
  );
}

/** Scrolling "made for everyone" strip. The second copy is hidden from assistive tech. */
export function Strip() {
  const row = (hidden?: boolean) => (
    <ul className="mk-strip-row" aria-hidden={hidden || undefined}>
      {AUDIENCE.map((a) => (
        <li key={a}>{a}</li>
      ))}
    </ul>
  );
  return (
    <div className="mk-strip">
      <span className="mk-strip-label">Made for everyone</span>
      <div className="mk-strip-window">
        <div className="mk-strip-track">
          {row()}
          {row(true)}
        </div>
      </div>
    </div>
  );
}

const CV_THUMBS = ["Classic", "Modern", "Projects", "Minimal"] as const;
const ABOUT_ROWS = ["Projects", "Experience", "CV", "Contact"] as const;

/** "Why Dosinex": four tiles of different sizes, each showing the idea instead of only stating it. */
export function AboutBento({ host }: { host: string }) {
  return (
    <Section deco={["blob"]} labelledBy="about-title">
      <div className="mk-head mk-head--center">
        <span className="mk-eyebrow">
          <i aria-hidden="true" /> Why Dosinex
        </span>
        <h2 id="about-title" className="mk-statement">
          Your work deserves{" "}
          <span className="mk-inline-icon">
            <Icon name="user" size={20} />
          </span>{" "}
          to be seen.
        </h2>
      </div>
      <div className="mk-bento">
        <article className="mk-bt mk-bt--link">
          <span className="mk-bt-label">One link</span>
          <h3>Your page at one address</h3>
          <div className="mk-bt-visual" aria-hidden="true">
            <div className="mk-urlbar">
              <i />
              <span>
                {host}/<b>your-name</b>
              </span>
              <em />
            </div>
            <ul className="mk-bt-rows">
              {ABOUT_ROWS.map((r, i) => (
                <li key={r} style={{ animationDelay: `${i * 0.12}s` }}>
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </article>
        <article className="mk-bt mk-bt--cv">
          <span className="mk-bt-label">Four CV layouts</span>
          <h3>Visitors download the one you choose</h3>
          <ul className="mk-bt-docs" aria-label="Classic, Modern, Projects and Minimal layouts">
            {CV_THUMBS.map((name, i) => (
              <li key={name} className={i === 1 ? "is-picked" : undefined}>
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                {name}
              </li>
            ))}
          </ul>
        </article>
        <article className="mk-bt mk-bt--free">
          <span className="mk-bt-label">Your page</span>
          <b className="mk-bt-big">Free</b>
          <p>It stays there. Publish and update whenever you like.</p>
          <ul className="mk-bt-checks">
            <li>No card needed</li>
            <li>Change it any time</li>
          </ul>
        </article>
        <article className="mk-bt mk-bt--anyone">
          <span className="mk-bt-label">Who it is for</span>
          <b className="mk-bt-big">Anyone</b>
          <p>Any profession with work to show.</p>
          <ul className="mk-bt-cloud" aria-label="People who use it">
            {AUDIENCE.slice(0, 8).map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </article>
      </div>
    </Section>
  );
}

export function FeatureCards() {
  return (
    <Section tint deco={["dots", "waves"]} labelledBy="features-title">
      <SectionHead
        eyebrow="What you get"
        id="features-title"
        title="Everything people need to hire or contact you"
        lead="Your page, your CV, your enquiries and the switch that lets hiring teams find you all sit in one dashboard. There is nothing to design or host."
      />
      <div className="mk-center-cta">
        <MarketingButton href="/signup">Create your page</MarketingButton>
      </div>
      <AutoSlide>
        <ul className="mk-cards mk-cards--4 mk-cards--swipe">
          {FEATURES.map((f) => (
            <li key={f.title} className="mk-card mk-lift">
              <span className="mk-icon-tile">
                <Icon name={f.icon} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
      </AutoSlide>
    </Section>
  );
}

export function UseCaseCard({ useCase }: { useCase: UseCase }) {
  return (
    <article id={useCase.slug} className="mk-usecase mk-lift">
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
          <h2 id="cta-title">Show your work to clients and hiring teams</h2>
          <p>Create your page in a few minutes, free, and decide who can find you. Or start hiring from real work.</p>
          <div className="mk-cta-actions">
            <MarketingButton href={CTA.page.href} onDark>
              {CTA.page.label}
            </MarketingButton>
            <MarketingButton href={CTA.hire.href} variant="ghost" onDark>
              {CTA.hire.label}
            </MarketingButton>
          </div>
        </div>
      </section>
    </div>
  );
}
