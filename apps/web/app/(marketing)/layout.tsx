import type { ReactNode } from "react";
import { MarketingFooter } from "@/components/marketing/MarketingFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { InviteHere } from "@/components/pwa/GetApp";
import { shownPlans } from "@/lib/plans";
import "@/styles/marketing.css";
import "@/styles/site.css";

/** The public marketing site: Home, Product, Examples, Stories and Pricing share this frame. */
export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const { features } = await shownPlans();
  return (
    <div className="mk">
      <a href="#main" className="mk-skip">
        Skip to content
      </a>
      <MarketingHeader />
      <main id="main">{children}</main>
      <MarketingFooter />
      <InviteHere on={features.install} />
    </div>
  );
}
