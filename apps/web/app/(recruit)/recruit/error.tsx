"use client";

import Link from "next/link";
import { Button } from "@/components/sp/Button";

export default function RecruitError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="rc-page">
      <h1 className="rc-title">Something went wrong</h1>
      <p className="sp-alert" role="alert">
        <b>This page didn&rsquo;t finish loading.</b> Your roles, people and notes are safe. Check your connection and
        try again.
        {error.digest && <> Reference: {error.digest}</>}
      </p>
      <div className="rc-card-actions">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        <Link href="/recruit/find" className="sp-btn sp-btn--ghost">
          Use filters instead
        </Link>
        <Link href="/recruit" className="sp-btn sp-btn--ghost">
          Back to Home
        </Link>
      </div>
    </main>
  );
}
