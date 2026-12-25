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
                logo: `${origin}/brand/dosinex-mark.png?v=2`,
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
      </div>
    </>
  );
}
