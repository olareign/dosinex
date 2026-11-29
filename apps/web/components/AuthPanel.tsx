import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { Check, Search } from "lucide-react";
import Image from "next/image";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import "@/styles/site.css";

export type AuthSide = "both" | "talent" | "hiring";

/**
 * The sign-in, sign-up and account screens: the form on one side, and on wide screens a panel that says what this
 * account is for, in the product's own pictures. On a phone the panel steps aside and the form is the whole screen.
 */
export function AuthPanel({
  title,
  lead,
  side = "both",
  children,
}: {
  title: string;
  lead?: ReactNode;
  side?: AuthSide;
  children: ReactNode;
}) {
  return (
    <div className="au">
      <Aside side={side} />
      <main className="au-main">
        <div className="au-top">
          <Link href="/" aria-label="Dosinex home" className="au-top-logo">
            <Logo height={24} />
          </Link>
          <span className="au-top-end">
            <Link href="/" className="au-back">
              <ArrowLeft size={16} aria-hidden="true" /> Back to site
            </Link>
            <ThemeToggle />
          </span>
        </div>
        <section className="au-body" aria-labelledby="auth-title">
          <div className="au-head">
            <h1 id="auth-title" className="au-title">
              {title}
            </h1>
            {lead && <p className="au-lead">{lead}</p>}
          </div>
          {children}
        </section>
        <footer className="au-foot">
          <span>© {new Date().getFullYear()} Dosinex</span>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </footer>
      </main>
    </div>
  );
}

type Panel = {
  photo: string;
  alt: string;
  title: string;
  lead: string;
  points: readonly { lead: string; rest: string }[];
  credit: string;
};

// The people here are stock photographs (public/stock/CREDITS.md); the cards beside them are examples, not real users.
const PANELS: Record<AuthSide, Panel> = {
  both: {
    photo: "/stock/people/woman-desk.jpg",
    alt: "A smiling professional at her desk on a video call",
    title: "Welcome back to your work.",
    lead: "Your page, your tailored CVs and your enquiries are right where you left them.",
    points: [
      { lead: "Your page and CV,", rest: "always current with what you have done." },
      { lead: "Enquiries from clients and hiring teams,", rest: "saved in Leads and sent to your inbox." },
      { lead: "A CV for every job,", rest: "tailored in a minute from your own page." },
    ],
    credit: "Photo: Vitaly Gariev on Unsplash",
  },
  talent: {
    photo: "/stock/people/engineer.jpg",
    alt: "A civil engineer in a hard hat at a building site",
    title: "Show your work. Get found for it.",
    lead: "Free for any profession. Your projects, roles and certificates on one page that people can trust.",
    points: [
      { lead: "Projects with proof:", rest: "role, dates, photos, links and certificate scans." },
      { lead: "A CV tailored to each job,", rest: "written only from what is on your page." },
      { lead: "Found by hiring teams", rest: "when you switch it on. You stay in control." },
    ],
    credit: "Photo: Emmanuel Ikwuegbu on Unsplash",
  },
  hiring: {
    photo: "/stock/people/handshake.jpg",
    alt: "Two people shaking hands across a desk after an interview",
    title: "Hire from the work, not the keywords.",
    lead: "Search professionals who chose to be found. Every match shows its evidence, and what is missing.",
    points: [
      { lead: "Ask in plain words;", rest: "the assistant turns it into a search." },
      { lead: "Shortlist and compare", rest: "with private notes." },
      { lead: "Message people directly;", rest: "they reply if interested." },
    ],
    credit: "Photo: Cytonn Photography on Unsplash",
  },
};

function FloatCard({ side }: { side: AuthSide }) {
  if (side === "talent") {
    return (
      <div className="au-float">
        <b>A hiring team found this page</b>
        <span className="au-float-row">
          <Check size={15} strokeWidth={2.6} aria-hidden="true" />
          <span>
            <b>Roads</b> in project Road rehabilitation
          </span>
        </span>
        <span className="au-float-row">
          <Check size={15} strokeWidth={2.6} aria-hidden="true" />
          <span>
            <b>9 years</b> of experience
          </span>
        </span>
      </div>
    );
  }
  if (side === "hiring") {
    return (
      <div className="au-float">
        <span className="au-float-search">
          <Search size={15} aria-hidden="true" /> Accountant in Abuja, IFRS
        </span>
        <span>6 people match. Each with the evidence.</span>
      </div>
    );
  }
  return (
    <div className="au-float">
      <span className="au-float-row">
        <i aria-hidden="true" className="au-float-dot" />
        <b>New enquiry</b>
      </span>
      <span>“Are you available for a site project in March?”</span>
    </div>
  );
}

function Aside({ side }: { side: AuthSide }) {
  const panel = PANELS[side];
  return (
    <aside className="au-aside" aria-label="About Dosinex">
      <Image src={panel.photo} alt={panel.alt} fill sizes="50vw" className="au-photo" preload={side === "both"} />
      <div className="au-veil" aria-hidden="true" />
      <div className="au-aside-inner">
        <Link href="/" aria-label="Dosinex home" className="au-aside-logo">
          <Logo height={28} onDark />
        </Link>
        <FloatCard side={side} />
        <div className="au-aside-copy">
          <h2>{panel.title}</h2>
          <p>{panel.lead}</p>
          <ul className="au-points">
            {panel.points.map((pt) => (
              <li key={pt.lead}>
                <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                <span>
                  <b>{pt.lead}</b> {pt.rest}
                </span>
              </li>
            ))}
          </ul>
          <small>{panel.credit}</small>
        </div>
      </div>
    </aside>
  );
}
