import type { Metadata } from "next";
import { FeaturedCard } from "@/components/marketing/FeaturedCard";
import { FeatureRow } from "@/components/marketing/FeatureRow";
import { Hero } from "@/components/marketing/Hero";
import { MarketingButton } from "@/components/marketing/MarketingButton";
import { DashboardPreview, TailorMock } from "@/components/marketing/Mocks";
import {
  AboutBento,
  CtaBand,
  FeatureCards,
  Section,
  SectionHead,
  Strip,
  UseCaseGrid,
} from "@/components/marketing/Sections";
import { PriceSummary, ResultCard, TwoPaths } from "@/components/site/Blocks";
import { DemoButtons } from "@/components/site/DemoButtons";
import { USE_CASES } from "@/content/marketing";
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

export default async function HomePage() {
  const featured = await topFeatured();
  const origin = publicSiteUrl().origin;
  return (
    <>
      <script
        type="application/ld+json"
        // Structured data for search engines: the site and who runs it.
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
      <Hero />
      <Strip />
      <AboutBento host={publicSiteUrl().host} />
      <Section deco={["dots"]} labelledBy="paths-title">
        <SectionHead
          eyebrow="Two sides"
          id="paths-title"
          title="Professionals show their work. Hiring teams find it."
          lead="One place for both, with the evidence in between."
        />
        <TwoPaths />
      </Section>
      <FeatureCards />
      <Section deco={["dots"]} labelledBy="dash-title">
        <SectionHead
          eyebrow="Your dashboard"
          id="dash-title"
          title="See what your page is doing"
          lead="Views, enquiries and downloads, in one view you can read in a glance."
        />
        <DashboardPreview />
      </Section>
      <Section tint deco={["dots"]} id="tailor">
        <FeatureRow
          flip
          eyebrow="Tailor to a job"
          title="Tailor your CV to every job you apply for"
          text="Paste a job link or its description. Dosinex rewords your headline, summary and experience around what the job asks for, using only what is already on your page."
          points={[
            "Nothing is invented: every fact comes from your page, and a figure that is not there is flagged",
            "Keep a version per application and download any of them as a PDF",
            "Your page only changes if you choose to use a version on it",
          ]}
        >
          <TailorMock />
        </FeatureRow>
      </Section>
      <Section>
        <FeatureRow
          eyebrow="For hiring teams"
          title="Matches you can check, not scores you have to trust"
          text="Recruiters describe who they need in plain words. Each person who matches comes with the evidence: which project, which role, which certificate. What is missing is said plainly too."
          points={[
            "Only people who switched on “Let recruiters find me”",
            "Never their phone, email or private details: recruiters write, people reply if interested",
            "Shortlist, compare side by side and keep notes",
          ]}
        >
          <ResultCard />
        </FeatureRow>
        <div className="mk-center-cta">
          <MarketingButton href="/hiring" variant="ghost">
            How sourcing works
          </MarketingButton>
        </div>
      </Section>
      {featured.length > 0 && (
        <Section tint labelledBy="home-featured">
          <SectionHead
            eyebrow="Featured"
            id="home-featured"
            title="Pages people are visiting right now"
            lead="Real pages, most viewed first. Owners choose whether to appear here."
          />
          <ul className="mk-cards mk-cards--fill">
            {featured.map((u, i) => (
              <li key={u.slug}>
                <FeaturedCard user={u} rank={i + 1} />
              </li>
            ))}
          </ul>
          <div className="mk-center-cta">
            <MarketingButton href="/featured" variant="ghost">
              See all featured pages
            </MarketingButton>
          </div>
        </Section>
      )}
      <Section deco={["dots"]} id="pricing" labelledBy="price-title">
        <SectionHead
          eyebrow="Pricing"
          id="price-title"
          title="Free to start. Pay only when it earns its keep."
          lead="Prices in naira, paid through Paystack by card, bank transfer or USSD."
        />
        <PriceSummary />
      </Section>
      {demoEnabled() && (
        <Section tint labelledBy="demo-title">
          <SectionHead
            eyebrow="Try it first"
            id="demo-title"
            title="Explore both sides with sample data"
            lead="Step into the real product as a professional or a hiring team. Nothing you do there is sent or charged."
          />
          <div className="mk-demo-wrap">
            <DemoButtons />
          </div>
        </Section>
      )}
      <Section deco={["blob", "waves"]} labelledBy="home-usecases">
        <SectionHead
          eyebrow="Use cases"
          id="home-usecases"
          title="Made for the work you actually do"
          lead="Whatever your field, a page that shows your work and makes it easy to reach you."
        />
        <UseCaseGrid items={USE_CASES.slice(0, 3)} />
        <div className="mk-center-cta">
          <MarketingButton href="/use-cases" variant="ghost">
            See more use cases
          </MarketingButton>
        </div>
      </Section>
      <CtaBand />
    </>
  );
}
