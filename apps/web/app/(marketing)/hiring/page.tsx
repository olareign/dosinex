import type { Metadata } from "next";
import { HiringHero, HiringResults, HiringSteps, HiringTrust } from "@/components/home/HiringSections";
import { DemoButtons } from "@/components/site/DemoButtons";
import { demoEnabled } from "@/lib/demo";
import "@/styles/home.css";

const TITLE = "For hiring teams";
const DESCRIPTION =
  "Find professionals by the work they have actually done. Describe who you need in plain words, see the evidence for every match, shortlist and message them.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/hiring" },
  openGraph: { title: `${TITLE} · Dosinex`, description: DESCRIPTION, url: "/hiring" },
};

export default function HiringPage() {
  return (
    <div className="hm">
      <HiringHero />
      <HiringSteps />
      <HiringResults />
      <HiringTrust />
      {demoEnabled() && (
        <section className="hm-sec" aria-labelledby="hiring-demo">
          <div className="hm-wrap hm-center" style={{ gap: 32 }}>
            <h2 id="hiring-demo" className="hm-h2" style={{ maxWidth: 760 }}>
              See it with sample people first
            </h2>
            <p className="hm-lead">
              Open the recruiter side with made-up professionals. Search, shortlist and draft a message; nothing is
              sent.
            </p>
            <DemoButtons />
          </div>
        </section>
      )}
    </div>
  );
}
