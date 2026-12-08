import type { Metadata } from "next";
import "@/styles/home.css";
import {
  HomeBento,
  HomeHero,
  HomeHiring,
  HomeHow,
  HomePricing,
  HomeStrip,
  HomeTwoSides,
  HomeExamples,
} from "@/components/home/HomeSections";
import { DemoButtons } from "@/components/site/DemoButtons";
import { demoEnabled } from "@/lib/demo";
import { publicSiteUrl } from "@/lib/env";
import { jsonLd } from "@/lib/seo";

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

export default function HomePage() {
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
              {
                "@type": "Organization",
                name: "Dosinex",
                url: origin,
                logo: `${origin}/brand/dosinex-mark.png`,
                email: "support@dosinex.com",
              },
            ],
          }),
        }}
      />
      <div className="hm">
        <HomeHero />
        <HomeStrip />
        <HomeExamples />
        <HomeTwoSides />
        <HomeHow />
        <HomeBento />
        <HomeHiring />
        <HomePricing />
        {demoEnabled() && (
          <section className="hm-sec" aria-labelledby="demo-title" style={{ paddingTop: 0 }}>
            <div className="hm-wrap hm-center" style={{ gap: 32 }}>
              <span className="hm-eyebrow">
                <i />
                Try it first
              </span>
              <h2 id="demo-title" className="hm-h2" style={{ maxWidth: 760 }}>
                Explore both sides with demo accounts
              </h2>
              <p className="hm-lead">Sample people and data. Nothing you do there is sent or charged.</p>
              <DemoButtons />
            </div>
          </section>
        )}
      </div>
    </>
  );
}
