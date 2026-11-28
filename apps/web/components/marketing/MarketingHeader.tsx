import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { MobileMenu } from "@/components/MobileMenu";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { CTA, NAV } from "@/content/marketing";
import { HeaderActions } from "./HeaderActions";
import { MarketingNav } from "./MarketingNav";

export function MarketingHeader() {
  return (
    <header className="mk-header">
      <div className="mk-wrap mk-header-inner">
        <Link href="/" className="mk-brand">
          <Logo height={28} />
        </Link>
        <MarketingNav />
        <div className="mk-header-actions">
          <ThemeToggle />
          <HeaderActions />
          <MobileMenu
            className="mk-menu"
            links={NAV}
            footer={
              <>
                <Link href={CTA.page.href} className="mk-btn mk-btn--primary">
                  {CTA.page.label}
                </Link>
                <Link href={CTA.hire.href} className="mk-btn mk-btn--ghost">
                  {CTA.hire.label}
                </Link>
                <Link href="/login" className="mk-btn mk-btn--ghost">
                  Sign in
                </Link>
              </>
            }
          />
        </div>
      </div>
    </header>
  );
}
