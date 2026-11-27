import { Check, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { FeaturedCard } from "@/components/marketing/FeaturedCard";
import { MarketingButton } from "@/components/marketing/MarketingButton";
import { TailorMock } from "@/components/marketing/Mocks";
import {
  CloseBand,
  PriceSummary,
  ResultCard,
  Section,
  SectionHead,
  Steps,
  Ticks,
  TwoPaths,
} from "@/components/site/Blocks";
import { DemoButtons } from "@/components/site/DemoButtons";
import { MatchVisual } from "@/components/site/MatchVisual";
import { demoEnabled } from "@/lib/demo";
import { publicSiteUrl } from "@/lib/env";
import { jsonLd } from "@/lib/seo";
import { getFeaturedUsersCached, type FeaturedUser } from "@/lib/showcase";

const TITLE = "Dosinex · Show your work. Get found for it.";
const DESCRIPTION =
  "A page for your work and a CV tailored to every job, free for any profession. Hiring teams find people by the work they have actually done, with the evidence for every match.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/", type: "website" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

// The featured strip follows the live ranking; a page going live drops it at once, views refresh it every minute.
export const revalidate = 60;

/** The landing page must still load if the ranking cannot be read. */
async function topFeatured(): Promise<FeaturedUser[]> {
  try {
    return await getFeaturedUsersCached(3);
  } catch (err) {
    console.error("[featured] ranking unavailable:", err instanceof Error ? err.message : err);
    return [];
  }
}

const PRO_STEPS = [
  {
    title: "Add your work",
    text: "Start from your CV or a few short questions. Add projects with your role, dates, photos and links, and certificates with their scans.",
  },
  {
    title: "Tailor your CV to each job",
    text: "Paste the job. AI rewrites your headline, summary and experience around it, from what is on your page, and you download the PDF.",
  },
  {
    title: "Share one link, and get found",
    text: "Send your page instead of attachments. Switch on “Let recruiters find me” and hiring teams can reach you too.",
  },
];

export default async function HomePage() {
  const [featured, demo] = [await topFeatured(), demoEnabled()];
  const origin = publicSiteUrl().origin;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd({
            "@context": "https://schema.org",
            "@graph": [
              { "@type": "WebSite", name: "Dosinex", url: origin, description: DESCRIPTION },
              { "@type": "Organization", name: "Dosinex", url: origin },
            ],
          }),
        }}
      />

      <section className="ds-hero" aria-labelledby="hero-title">
        <div className="mk-wrap ds-hero-grid">
          <div className="ds-hero-copy">
            <h1 id="hero-title" className="ds-display">
              Show your work. Get found for it.
            </h1>
            <p className="ds-lead">
              Dosinex turns your projects, experience and certificates into one page and a CV you can tailor to any
              job. Hiring teams find you by the work you have actually done, and see the proof.
            </p>
            <div className="ds-actions">
              <MarketingButton href="/signup">Create your page, free</MarketingButton>
              <MarketingButton href="/hiring" variant="ghost">
                I&apos;m hiring
              </MarketingButton>
            </div>
            <ul className="ds-hero-foot">
              <li>
                <Check size={16} strokeWidth={2.5} aria-hidden="true" /> Any profession
              </li>
              <li>
                <Check size={16} strokeWidth={2.5} aria-hidden="true" /> Free page, no card
              </li>
              <li>
                <Check size={16} strokeWidth={2.5} aria-hidden="true" /> You choose who can find you
              </li>
            </ul>
          </div>
          <MatchVisual />
        </div>
      </section>

      <Section labelledBy="paths-title">
        <SectionHead
          id="paths-title"
          center
          title="Two sides, one place"
          lead="Professionals show what they have done. Hiring teams find them by it. Nothing in between is guesswork."
        />
        <TwoPaths />
      </Section>

      <Section tint labelledBy="steps-title">
        <SectionHead
          id="steps-title"
          kicker={<>For professionals</>}
          title="From scattered files to one page in an afternoon"
          lead="Your CV, your project photos, your certificates and your links stop living in five places."
        />
        <Steps steps={PRO_STEPS} />
      </Section>

      <Section labelledBy="tailor-title" id="tailor">
        <div className="ds-proof">
          <div className="ds-stack">
            <span className="ds-kicker">
              <Sparkles size={18} aria-hidden="true" /> Tailor to a job
            </span>
            <h2 id="tailor-title" className="ds-h2">
              A CV for every job, without making anything up
            </h2>
            <p className="ds-lead">
              Paste a job link or its description. Your headline, summary and experience are reworded around what the
              job asks for, using only what is already on your page.
            </p>
            <Ticks
              items={[
                "Every fact comes from your page; a figure that is not there is flagged, never invented",
                "Keep a version per application and download any of them as a PDF",
                "Your page only changes if you choose to use a version on it",
              ]}
            />
          </div>
          <TailorMock />
        </div>
      </Section>

      <Section tint labelledBy="proof-title">
        <div className="ds-proof">
          <ResultCard />
          <div className="ds-stack">
            <span className="ds-kicker">
              <ShieldCheck size={18} aria-hidden="true" /> For hiring teams
            </span>
            <h2 id="proof-title" className="ds-h2">
              Matches you can check, not scores you have to trust
            </h2>
            <p className="ds-lead">
              Describe who you need in plain words. Each person who matches comes with the evidence: which project,
              which role, which certificate. What is missing is said plainly too.
            </p>
            <Ticks
              items={[
                "Only people who switched on “Let recruiters find me”",
                "Never their phone, email or private details: you write to them, they reply if interested",
                "Shortlist, compare side by side and keep notes",
              ]}
            />
            <div className="ds-actions">
              <MarketingButton href="/hiring">How sourcing works</MarketingButton>
            </div>
          </div>
        </div>
      </Section>

      {featured.length > 0 && (
        <Section labelledBy="home-featured">
          <SectionHead
            id="home-featured"
            title="Pages people are opening right now"
            lead="Real pages, most visited first. Owners choose whether to appear here."
          />
          <ul className="mk-cards mk-cards--fill">
            {featured.map((u, i) => (
              <li key={u.slug}>
                <FeaturedCard user={u} rank={i + 1} />
              </li>
            ))}
          </ul>
          <div className="ds-actions ds-center">
            <MarketingButton href="/featured" variant="ghost">
              See all featured pages
            </MarketingButton>
          </div>
        </Section>
      )}

      <Section tint labelledBy="price-title" id="pricing">
        <SectionHead
          id="price-title"
          center
          title="Free to start. Pay only when it earns its keep."
          lead="Prices in naira, paid through Paystack by card, bank transfer or USSD."
        />
        <PriceSummary />
      </Section>

      {demo && (
        <Section labelledBy="demo-title">
          <div className="ds-proof">
            <SectionHead
              id="demo-title"
              title="Try both sides before you sign up"
              lead="Step into the real product with sample people and sample data. Nothing you do there is sent or charged."
            />
            <DemoButtons />
          </div>
        </Section>
      )}

      <CloseBand
        title="Your work deserves to be seen"
        text="Make your page in a few minutes. It is free, and you decide who can find you."
        primary={{ href: "/signup", label: "Create your page" }}
        secondary={{ href: "/signup?as=recruiter", label: "Start hiring" }}
      />
    </>
  );
}
