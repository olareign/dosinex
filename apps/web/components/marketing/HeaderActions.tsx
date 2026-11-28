"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CTA } from "@/content/marketing";

/**
 * The header's three actions: Sign in, a secondary button and one primary button. Each audience has its own sign-up, so
 * the primary one follows the page: it is "Start hiring" on the hiring page and "Create your page" everywhere else.
 */
export function HeaderActions() {
  const onHiring = usePathname().startsWith("/hiring");
  const primary = onHiring ? CTA.hire : CTA.page;
  const secondary = onHiring ? CTA.page : CTA.hire;
  return (
    <>
      <Link href="/login" className="mk-signin">
        Sign in
      </Link>
      <Link href={secondary.href} className="mk-btn mk-btn--ghost mk-btn--sm mk-header-second">
        {secondary.label}
      </Link>
      <Link href={primary.href} className="mk-btn mk-btn--primary mk-btn--sm mk-header-cta">
        {primary.label}
      </Link>
    </>
  );
}
