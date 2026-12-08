"use client";

import Link from "next/link";
import { CTA } from "@/content/marketing";
import { useSignedIn } from "./signed-in";

/** The buttons under the links in the phone menu. */
export function MenuActions() {
  if (useSignedIn()) {
    return (
      <Link href="/dashboard" className="mk-btn mk-btn--primary">
        Dashboard
      </Link>
    );
  }
  return (
    <>
      <Link href={CTA.start.href} className="mk-btn mk-btn--primary">
        {CTA.start.label}
      </Link>
      <Link href="/login" className="mk-btn mk-btn--ghost">
        Sign in
      </Link>
    </>
  );
}
