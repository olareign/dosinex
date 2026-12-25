import { PrivacyChoice } from "@/components/consent/ConsentNotice";
import { GetApp } from "@/components/pwa/GetApp";
import { shownPlans } from "@/lib/plans";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { formatNaira } from "@/content/billing";
import { CTA, FOOTER_COLUMNS } from "@/content/marketing";
import { env } from "@/lib/env";
import wordmark from "@/public/brand/dosinex-logo-ondark.svg";
import { Deco } from "./Deco";
import { MarketingButton } from "./MarketingButton";

export async function MarketingFooter() {
  const { products, from, recruiter } = await shownPlans();
  const supportEmail = env().SUPPORT_EMAIL;
  return (
    <footer className="mk-footer">
      <Deco kinds={["lines", "waves"]} tone="white" />
      <div className="mk-wrap">
        <div className="mk-footer-top">
          <div>
            <h2>Show your work. Get found for it.</h2>
            <p>
              Make your page in a few minutes, or start hiring from the work people have actually done. No card is
              needed for either.
            </p>
          </div>
          <div className="mk-footer-cta">
            <MarketingButton href={CTA.page.href}>{CTA.page.label}</MarketingButton>
            <MarketingButton href={CTA.hire.href} variant="ghost">
              {CTA.hire.label}
            </MarketingButton>
          </div>
        </div>
        <ul className="mk-footer-model" aria-label="How Dosinex is paid for">
          <li>
            <b>Free for good</b>
            <span>Your page, CV downloads and enquiries</span>
          </li>
          <li>
            <b>Pro from {formatNaira(from.amountKobo)}</b>
            <span>Starter, Plus or Elite, for when you are applying. Never renews by itself.</span>
          </li>
          <li>
            <b>{formatNaira(products.recruiter_30.amountKobo)} a month</b>
            <span>For hiring teams, after {recruiter.trialDays} days free</span>
          </li>
          <li>
            <b>Paid through Paystack</b>
            <span>Card, bank transfer or USSD, in naira</span>
          </li>
        </ul>
        <div className="mk-footer-grid">
          <div className="mk-footer-brand">
            <Link href="/" className="mk-brand">
              <Logo height={30} onDark />
            </Link>
            <p>
              A page for your projects, a CV tailored to every job, and a way for hiring teams to find people by the
              work they have done.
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
              {col.title === "Help and account" && supportEmail && <a href={`mailto:${supportEmail}`}>Email support</a>}
              {col.title === "Help and account" && <GetApp />}
            </nav>
          ))}
        </div>
        <div className="mk-footer-bar">
          <span>© {new Date().getFullYear()} Dosinex. All rights reserved.</span>
          <span className="mk-footer-legal">
            <Link href="/terms">Terms of service</Link>
            <Link href="/privacy">Privacy policy</Link>
            <PrivacyChoice />
          </span>
        </div>
        <p className="mk-footer-credit">
          Photos from Unsplash: Emmanuel Ikwuegbu, Cytonn Photography, Vitaly Gariev, Christian Agbede, Boris Busorgin,
          Jakub Żerdzicki and others.
        </p>
      </div>
      <div className="mk-wordmark" aria-hidden="true">
        <Image src={wordmark} alt="" />
      </div>
    </footer>
  );
}
