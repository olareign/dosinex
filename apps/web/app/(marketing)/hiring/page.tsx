import type { Metadata } from "next";
import { HiringHero, HiringResults, HiringSteps, HiringTrust } from "@/components/home/HiringSections";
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
    </div>
  );
}
