"use client";

import { useTransition } from "react";
import { leaveDemo, resetDemoAction, switchDemo } from "@/lib/demo-actions";

/** Shown on every screen inside the demo: what this is, and how to switch side, start over or leave. */
export function DemoBar({ kind }: { kind: "professional" | "recruiter" }) {
  const other = kind === "recruiter" ? "professional" : "recruiter";
  const [pending, start] = useTransition();
  return (
    <div className="demo-bar" role="region" aria-label="Demo">
      <p>
        <b>Demo</b> · You&apos;re exploring as a {kind}. Sample data only; nothing is sent or charged.
      </p>
      <div className="demo-bar-actions">
        <button type="button" disabled={pending} onClick={() => start(() => switchDemo(other))}>
          Switch to {other}
        </button>
        <button type="button" disabled={pending} onClick={() => start(() => resetDemoAction(kind))}>
          {pending ? "Working…" : "Reset demo"}
        </button>
        <button type="button" disabled={pending} onClick={() => start(() => leaveDemo())}>
          Leave
        </button>
      </div>
    </div>
  );
}
