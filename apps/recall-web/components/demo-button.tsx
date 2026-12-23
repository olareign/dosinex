"use client";

import { openDemo } from "@/lib/actions";
import { Spinner, useJob } from "./ui";

export function DemoButton() {
  const { busy, run } = useJob();
  return (
    <button type="button" className="btn" style={{ minHeight: 52 }} disabled={busy} onClick={() => run(openDemo)}>
      {busy && <Spinner />}
      {busy ? "Opening the demo" : "Try the demo"}
    </button>
  );
}
