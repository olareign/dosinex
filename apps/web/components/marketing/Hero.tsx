import { ImageIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { Avatar } from "./Avatar";
import { Deco } from "./Deco";
import { Icon } from "./icons";
import { MarketingButton } from "./MarketingButton";

const BARS = [30, 45, 38, 60, 52, 78, 90];

function Bars({ values = BARS }: { values?: number[] }) {
  return (
    <div className="mk-bars" aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className="mk-bar" style={{ height: `${v}%`, animationDelay: `${i * 0.08}s` }} />
      ))}
    </div>
  );
}

function Chip({ children, on }: { children: string; on?: boolean }) {
  return <span className={on ? "mk-chip mk-chip--on" : "mk-chip"}>{children}</span>;
}

function Lines({ n, tone }: { n: number; tone?: "light" }) {
  const widths = [100, 86, 92, 60];
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className={tone === "light" ? "mk-line mk-line--light" : "mk-line"}
          style={{ width: `${widths[i % 4]}%` }}
        />
      ))}
    </>
  );
}

type HeroCard = {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  promise: string;
  rot: number;
  lift: number;
  delay: number;
  dur: number;
  variant?: "dark" | "accent";
  body: React.ReactNode;
};

const CARDS: HeroCard[] = [
  {
    icon: "search",
    label: "Found by hiring teams",
    promise: "Recruiters find you by your work, with the proof.",
    rot: 26,
    lift: 18,
    delay: 0.2,
    dur: 7,
    body: (
      <>
        <div className="mk-hc-chips">
          <Chip on>Node.js</Chip>
          <Chip on>Lagos</Chip>
          <Chip>5 yrs</Chip>
        </div>
        <Lines n={2} />
      </>
    ),
  },
  {
    icon: "grid",
    label: "Portfolio page",
    promise: "Projects with photos, role and status.",
    rot: 18,
    lift: 6,
    delay: 0.6,
    dur: 6.4,
    body: (
      <>
        <div className="mk-hc-photo">
          <span className="sp-frame" aria-hidden="true">
            <ImageIcon className="sp-frame-glyph" strokeWidth={1.5} />
          </span>
        </div>
        <div className="mk-hc-chips">
          <Chip on>Building</Chip>
          <Chip>Done</Chip>
        </div>
      </>
    ),
  },
  {
    icon: "eye",
    label: "Insights",
    promise: "See who viewed your page and what they opened.",
    rot: 9,
    lift: -2,
    delay: 1,
    dur: 5.8,
    body: (
      <>
        <b className="mk-hc-num">248</b>
        <Bars />
      </>
    ),
  },
  {
    icon: "link",
    label: "Your link",
    promise: "dosinex.com/you, live in minutes.",
    rot: 0,
    lift: -12,
    delay: 0,
    dur: 6.8,
    variant: "accent",
    body: <span className="mk-hc-publish">Publish</span>,
  },
  {
    icon: "doc",
    label: "CV layouts",
    promise: "You pick the layout. Visitors get one clean PDF.",
    rot: -9,
    lift: -2,
    delay: 0.4,
    dur: 6.2,
    body: (
      <>
        <div className="mk-hc-layouts">
          <span className="mk-hc-layout mk-hc-layout--on">
            <Lines n={4} />
          </span>
          <span className="mk-hc-layout">
            <Lines n={4} />
          </span>
        </div>
        <div className="mk-hc-chips">
          <Chip on>Modern</Chip>
          <Chip>Classic</Chip>
        </div>
      </>
    ),
  },
  {
    icon: "mail",
    label: "Enquiries",
    promise: "Messages land in your inbox and leads list.",
    rot: -18,
    lift: 6,
    delay: 0.8,
    dur: 7.2,
    variant: "dark",
    body: (
      <>
        <div className="mk-hc-lead">
          <Avatar label="C" size={28} />
          <div>
            <b>A recruiter</b>
            <Lines n={2} tone="light" />
          </div>
        </div>
        <span className="mk-chip mk-chip--on">1 unread</span>
      </>
    ),
  },
  {
    icon: "wand",
    label: "Tailor to a job",
    promise: "Reword your CV for each job you apply for.",
    rot: -26,
    lift: 18,
    delay: 1.2,
    dur: 6.6,
    body: (
      <>
        <Lines n={3} />
        <div className="mk-hc-chips">
          <Chip on>Frontend</Chip>
          <Chip>Backend</Chip>
          <Chip>Fullstack</Chip>
        </div>
      </>
    ),
  },
];

function HeroCardList({ clone }: { clone?: boolean }) {
  return (
    <ul className={clone ? "mk-hcards mk-hcards--clone" : "mk-hcards"} aria-hidden={clone || undefined}>
      {CARDS.map((c, i) => (
        <li key={c.label} className="mk-fl" style={{ animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
          <article
            className={["mk-hcard", c.variant && `mk-hcard--${c.variant}`].filter(Boolean).join(" ")}
            style={
              { "--rot": `${c.rot}deg`, "--lift": `${c.lift}px`, "--tilt": `${i % 2 ? 2.5 : -2.5}deg` } as CSSProperties
            }
          >
            <header>
              <span className="mk-hc-icon">
                <Icon name={c.icon} size={15} />
              </span>
              <b>{c.label}</b>
            </header>
            <p>{c.promise}</p>
            <div className="mk-hc-body">{c.body}</div>
          </article>
        </li>
      ))}
    </ul>
  );
}

export function Hero() {
  return (
    <div className="mk-hero-shell">
      <section className="mk-hero" aria-labelledby="hero-title">
        <Deco kinds={["dots", "arcs", "waves", "blob"]} />
        <div className="mk-hero-copy">
          <span className="mk-eyebrow mk-up" style={{ animationDelay: ".05s" }}>
            <i aria-hidden="true" /> For professionals and hiring teams
          </span>
          <h1 id="hero-title" className="mk-up" style={{ animationDelay: ".15s" }}>
            Show your work. Get found for it.
          </h1>
          <p className="mk-up" style={{ animationDelay: ".3s" }}>
            One page for your projects, experience and certificates, and a CV you can tailor to any job. Hiring teams
            find you by the work you have actually done.
          </p>
          <div className="mk-hero-actions mk-up" style={{ animationDelay: ".45s" }}>
            <MarketingButton href="/hiring" variant="ghost">
              I&apos;m hiring
            </MarketingButton>
            <MarketingButton href="/signup">Create your page, free</MarketingButton>
          </div>
          <ul className="mk-proof mk-up" style={{ animationDelay: ".55s" }}>
            {["Free page, no card", "Any profession", "You choose who finds you"].map((t) => (
              <li key={t}>
                <Icon name="check" size={15} />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="mk-hero-cards mk-up" style={{ animationDelay: ".6s" }}>
          {/* Desktop: one fanned row. Phones: the same cards glide past as a loop, so the list is rendered twice and the
              second copy is hidden from assistive tech. */}
          <div className="mk-hcards-window">
            <div className="mk-hcards-track">
              <HeroCardList />
              <HeroCardList clone />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
