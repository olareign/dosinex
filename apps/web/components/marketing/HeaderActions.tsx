"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CTA } from "@/content/marketing";

/**
 * The header has two actions only: Sign in, and one primary button. Both audiences sign up from the same screen, which
 * starts on the right tab, so the button follows the page: it opens the hiring tab on the hiring page and the
 * professional tab everywhere else. The audiences' own buttons live in the hero, the pricing cards and the footer.
 */
export function HeaderActions() {
  const href = usePathname().startsWith("/hiring") ? CTA.hire.href : CTA.start.href;
  return (
    <>
      <Link href="/login" className="mk-signin">
        Sign in
      </Link>
      <Link href={href} className="mk-btn mk-btn--primary mk-btn--sm mk-header-cta">
        {CTA.start.label}
      </Link>
    </>
  );
}
