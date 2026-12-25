import type { Metadata } from "next";
import { PricingCompare, PricingFaq, PricingHead, PricingPlans } from "@/components/home/PricingSections";
import "@/styles/home.css";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Your page is free for good. Starter, Plus and Elite for when you are applying, and a monthly plan for hiring teams, paid in naira.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <div className="hm hm-narrow">
      <PricingHead />
      <PricingPlans />
      <PricingCompare />
      <PricingFaq />
    </div>
  );
}
