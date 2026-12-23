"use client";

import { openDemo } from "@/lib/actions";
import { Spinner, useJob } from "./ui";

export function DemoButton({ className = "btn" }: { className?: string }) {
  const { busy, run } = useJob();
  return (
    <button type="button" className={className} style={{ minHeight: 52 }} disabled={busy} onClick={() => run(openDemo)}>
      {busy && <Spinner />}
      {busy ? "Opening the demo" : "Try the demo"}
    </button>
  );
}
