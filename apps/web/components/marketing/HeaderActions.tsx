"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CTA } from "@/content/marketing";
import { useSignedIn } from "./signed-in";

/**
 * Signed out, the header has two actions only: Sign in, and one primary button. Both audiences sign up from the same
 * screen, which starts on the right tab, so the button follows the page: it opens the hiring tab on the hiring page and
 * the professional tab everywhere else. Signed in, both give way to one button back to the dashboard.
 */
export function HeaderActions() {
  const pathname = usePathname();
  const signedIn = useSignedIn();
  if (signedIn) {
    // Recruiters who open /dashboard are sent on to their own. Unlike the signup button, this one stays on phones.
    return (
      <Link href="/dashboard" className="mk-btn mk-btn--primary mk-btn--sm mk-header-dash">
        Dashboard
      </Link>
    );
  }
  const href = pathname.startsWith("/hiring") ? CTA.hire.href : CTA.start.href;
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
