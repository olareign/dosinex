"use client";

import Link from "next/link";
import { Button } from "@/components/sp/Button";

export default function RecruitError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="rc-page">
      <h1 className="rc-title">Something went wrong</h1>
      <p className="sp-alert" role="alert">
        We couldn&rsquo;t load this page. Your shortlist is safe.
        {error.digest && <> Reference: {error.digest}</>}
      </p>
      <div className="rc-card-actions">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        <Link href="/recruit/find" className="sp-btn sp-btn--ghost">
          Back to search
        </Link>
      </div>
    </main>
  );
}
