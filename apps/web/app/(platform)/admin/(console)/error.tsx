"use client";

import Link from "next/link";
import { Button } from "@/components/sp/Button";

export default function AdminError({ retry }: { error: Error; retry: () => void }) {
  return (
    <section className="ad-card ad-oops">
      <h1>This page didn’t load</h1>
      <p>Nothing was changed. Try again, and if it keeps happening check System.</p>
      <div className="ad-inline">
        <Button variant="primary" onClick={() => retry()}>
          Try again
        </Button>
        <Link href="/admin" className="sp-btn">
          Back to overview
        </Link>
      </div>
    </section>
  );
}
