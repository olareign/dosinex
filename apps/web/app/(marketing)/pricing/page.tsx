import type { Metadata } from "next";
import { Faq, PageHead } from "@/components/marketing/Sections";
import { CloseBand, PriceSummary, Section, SectionHead } from "@/components/site/Blocks";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Your page is free for good. Pro passes for when you are applying, and a monthly plan for hiring teams, paid in naira.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <>
      <PageHead
        eyebrow="Pricing"
        title="Free to start. Pay only when it earns its keep."
        lead="Your page stays free. Professionals buy a pass when they are applying; hiring teams pay monthly after a free trial. Prices in naira through Paystack: card, bank transfer or USSD."
      />
      <Section labelledBy="plans-title">
        <h2 id="plans-title" className="sp-visually-hidden">
          Plans
        </h2>
        <PriceSummary />
      </Section>
      <Section tint id="questions" labelledBy="faq-title">
        <SectionHead id="faq-title" title="Before you choose" />
        <Faq />
      </Section>
      <CloseBand
        title="Start free today"
        text="Make your page in a few minutes, or start a recruiter trial. No card needed for either."
        primary={{ href: "/signup", label: "Create your page" }}
        secondary={{ href: "/signup?as=recruiter", label: "Start hiring" }}
      />
    </>
  );
}
