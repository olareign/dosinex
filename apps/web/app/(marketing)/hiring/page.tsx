import { Lock, MessageSquare, Search, Star } from "lucide-react";
import type { Metadata } from "next";
import { MarketingButton } from "@/components/marketing/MarketingButton";
import { CloseBand, ResultCard, Section, SectionHead, Steps, Ticks } from "@/components/site/Blocks";
import { DemoButtons } from "@/components/site/DemoButtons";
import { MatchVisual } from "@/components/site/MatchVisual";
import { formatNaira, PRODUCTS, RECRUITER_TRIAL_DAYS } from "@/content/billing";
import { demoEnabled } from "@/lib/demo";

const TITLE = "For hiring teams";
const DESCRIPTION =
  "Find professionals by the work they have actually done. Describe who you need in plain words, see the evidence for every match, shortlist and message them.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/hiring" },
  openGraph: { title: `${TITLE} · Dosinex`, description: DESCRIPTION, url: "/hiring" },
};

const STEPS = [
  {
    title: "Describe who you need",
    text: "In plain words, the way you would brief a colleague. The assistant turns it into skills, a place and years, which you can adjust.",
  },
  {
    title: "Check the evidence",
    text: "Each match shows where on the person's page the proof is (a project, a role, a certificate) and what is not shown.",
  },
  {
    title: "Shortlist and reach out",
    text: "Save people with a note, compare them side by side, and send a message. They reply to your email if they are interested.",
  },
];

const FEATURES = [
  {
    icon: Search,
    title: "Search in plain words",
    text: "“Chartered accountant in Abuja, IFRS, 5 years.” Or use filters for skills, place, years and availability.",
  },
  {
    icon: Star,
    title: "Shortlist and compare",
    text: "Keep up to 200 people with private notes, and compare their place, years, skills and projects side by side.",
  },
  {
    icon: MessageSquare,
    title: "Draft the first message",
    text: "Describe the role and get a draft that mentions their real work. You edit it and confirm before anything is sent.",
  },
  {
    icon: Lock,
    title: "Respectful by design",
    text: "Only people who chose to be found. No phone numbers or private details: your message reaches them, and they decide.",
  },
];

export default function HiringPage() {
  const demo = demoEnabled();
  return (
    <>
      <section className="ds-hero" aria-labelledby="hiring-title">
        <div className="mk-wrap ds-hero-grid">
          <div className="ds-hero-copy">
            <h1 id="hiring-title" className="ds-display">
              Hire from the work, not the keywords.
            </h1>
            <p className="ds-lead">
              Search professionals in every field by what they have done. Every match comes with its evidence, so you
              spend your time on the right conversations.
            </p>
            <div className="ds-actions">
              <MarketingButton href="/signup?as=recruiter">Start a {RECRUITER_TRIAL_DAYS}-day free trial</MarketingButton>
              {demo && (
                <MarketingButton href="/login#explore" variant="ghost">
                  Try the demo
                </MarketingButton>
              )}
            </div>
            <p className="ds-note">
              Then {formatNaira(PRODUCTS.recruiter_30.amountKobo)} a month. No card to start, nothing renews by itself.
            </p>
          </div>
          <MatchVisual />
        </div>
      </section>

      <Section tint labelledBy="how-title">
        <SectionHead id="how-title" title="How sourcing works" />
        <Steps steps={STEPS} />
      </Section>

      <Section labelledBy="feat-title">
        <div className="ds-proof">
          <div className="ds-stack">
            <SectionHead
              id="feat-title"
              title="Built for the shortlist, not the job board"
              lead="Dosinex is not an applicant tracker and does not run your hiring. It helps you find and approach the right people faster."
            />
            <ul className="ds-features">
              {FEATURES.map(({ icon: Glyph, title, text }) => (
                <li key={title}>
                  <Glyph size={22} strokeWidth={1.8} aria-hidden="true" />
                  <div>
                    <h3 className="ds-h3">{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <ResultCard />
        </div>
      </Section>

      <Section tint labelledBy="trust-title">
        <SectionHead
          id="trust-title"
          title="What you can rely on, and what you cannot"
          lead="Pages are written by the professionals themselves. Dosinex shows you where the evidence is; it does not certify it."
        />
        <Ticks
          items={[
            <>
              <b>No invented facts.</b> Summaries and drafts use only what is on the person&apos;s page, and say what is
              missing.
            </>,
            <>
              <b>No hidden ranking.</b> People are ordered by how much of your request their page shows, with the reasons
              listed.
            </>,
            <>
              <b>You decide.</b> Who to contact and who to hire is always yours. Check what matters before an offer.
            </>,
          ]}
        />
      </Section>

      {demo && (
        <Section labelledBy="hiring-demo">
          <div className="ds-proof">
            <SectionHead
              id="hiring-demo"
              title="See it with sample people first"
              lead="Open the recruiter side with six made-up professionals. Search, shortlist and draft a message; nothing is sent."
            />
            <DemoButtons />
          </div>
        </Section>
      )}

      <CloseBand
        title="Start with two weeks free"
        text={`Search, shortlist and message for ${RECRUITER_TRIAL_DAYS} days. Your shortlist is kept if you stop.`}
        primary={{ href: "/signup?as=recruiter", label: "Start free trial" }}
        secondary={{ href: "/pricing#hiring", label: "See pricing" }}
      />
    </>
  );
}
