import type { Metadata } from "next";
import { CtaBand, Faq, PageHead, Plans, Section, SectionHead } from "@/components/marketing/Sections";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Your page is free for good. Pro passes for job seekers, and monthly plans for recruiters, paid in naira.",
};

export default function PricingPage() {
  return (
    <>
      <PageHead
        eyebrow="Pricing"
        title="Free to start. Pay only when you need more."
        lead="Your page stays free. Pro is a pass you buy when you are applying; recruiters pay monthly after a free trial."
      />
      <Section>
        <Plans />
      </Section>
      <Section id="questions" labelledBy="faq-title">
        <SectionHead eyebrow="Questions" id="faq-title" title="Before you sign up" />
        <Faq />
      </Section>
      <CtaBand />
    </>
  );
}
