import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { MobileMenu } from "@/components/MobileMenu";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { NAV } from "@/content/marketing";
import { HeaderActions } from "./HeaderActions";
import { MarketingNav } from "./MarketingNav";
import { MenuActions } from "./MenuActions";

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
          <MobileMenu className="mk-menu" links={NAV} footer={<MenuActions />} />
        </div>
      </div>
    </header>
  );
}
