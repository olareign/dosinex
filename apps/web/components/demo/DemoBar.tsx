"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { leaveDemo, resetDemoAction, switchDemo } from "@/lib/demo-actions";

/** Shown on every screen inside the demo: what this is, and how to switch side, start over or leave. */
export function DemoBar({ kind }: { kind: "professional" | "recruiter" }) {
  const other = kind === "recruiter" ? "professional" : "recruiter";
  const [pending, start] = useTransition();
  // On phones the bar is one slim line; the three buttons open under it on request.
  const [open, setOpen] = useState(false);
  // The bar stays at the top; the menus below size themselves to the space left (--demo-bar-h), so their bottom
  // buttons (Settings, Log out) are never pushed off the screen. It wraps on small screens, so it is measured.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--demo-bar-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--demo-bar-h");
    };
  }, []);
  return (
    <div ref={bar} className="demo-bar" role="region" aria-label="Demo" data-open={open}>
      <p>
        <b>Demo</b> · You&apos;re exploring as a {kind}.
        <span className="demo-bar-long"> Sample data only; nothing is sent or charged.</span>
      </p>
      <button
        type="button"
        className="demo-bar-toggle"
        aria-expanded={open}
        aria-controls="demo-bar-actions"
        onClick={() => setOpen((v) => !v)}
      >
        Options <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id="demo-bar-actions" className="demo-bar-actions">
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
