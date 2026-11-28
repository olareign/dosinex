import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { FOOTER_COLUMNS } from "@/content/marketing";
import { Deco } from "./Deco";
import { MarketingButton } from "./MarketingButton";

export function MarketingFooter() {
  return (
    <footer className="mk-footer">
      <Deco kinds={["lines", "waves"]} tone="white" />
      <div className="mk-wrap">
        <div className="mk-footer-top">
          <div>
            <h2>Your work deserves a proper page</h2>
            <p>Create yours in a few minutes. Your page is free, and no card is needed.</p>
          </div>
          <MarketingButton href="/signup">Create your page</MarketingButton>
        </div>
        <div className="mk-footer-grid">
          <div className="mk-footer-brand">
            <Link href="/" className="mk-brand">
              <Logo height={30} onDark />
            </Link>
            <p>
              One link for your projects, your CV and your enquiries. Built for anyone whose work deserves a proper
              page.
            </p>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title} className="mk-footer-col">
              <b>{col.title}</b>
              {col.links.map((l) => (
                <Link key={l.label} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </nav>
          ))}
        </div>
        <div className="mk-footer-bar">
          <span>© {new Date().getFullYear()} Dosinex. All rights reserved.</span>
          <span className="mk-footer-legal">
            <Link href="/terms">Terms of service</Link>
            <Link href="/privacy">Privacy policy</Link>
          </span>
        </div>
        <p className="mk-footer-credit">
          Photos from Unsplash: Emmanuel Ikwuegbu, Cytonn Photography, Vitaly Gariev, Christian Agbede, Boris Busorgin
          and Jakub Żerdzicki.
        </p>
      </div>
      <div className="mk-wordmark" aria-hidden="true">
        Dosinex
      </div>
    </footer>
  );
}
