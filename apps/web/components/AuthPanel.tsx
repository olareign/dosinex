import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { ResultCard, Ticks } from "@/components/site/Blocks";
import { MatchVisual } from "@/components/site/MatchVisual";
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
      <main className="au-main">
        <div className="au-top">
          <Link href="/" aria-label="Dosinex home">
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
      <aside className="au-aside" aria-label="About Dosinex">
        <div className="au-aside-inner">{ASIDE[side]}</div>
      </aside>
    </div>
  );
}

const ASIDE: Record<AuthSide, ReactNode> = {
  both: (
    <>
      <h2>Show your work. Get found for it.</h2>
      <p>Professionals show what they have done. Hiring teams find them by it, with the proof beside every match.</p>
      <MatchVisual />
    </>
  ),
  talent: (
    <>
      <h2>Your work, in one place people can trust</h2>
      <Ticks
        items={[
          <>
            <b>A page for your projects,</b> roles and certificates, with your own link.
          </>,
          <>
            <b>A CV tailored to each job,</b> written only from what is on your page.
          </>,
          <>
            <b>Found by hiring teams</b> if you choose, with their messages in your Leads.
          </>,
        ]}
      />
    </>
  ),
  hiring: (
    <>
      <h2>Hire from the work, not the keywords</h2>
      <p>Describe who you need. Every match shows where the evidence is, and what is not shown.</p>
      <ResultCard />
    </>
  ),
};
