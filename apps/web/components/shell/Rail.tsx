"use client";

import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

/** How far a finger or mouse must travel sideways to open or close the menu. */
const SWIPE = 40;

/**
 * The tablet icon rail's open/closed state (as in d-scims). The button at the top opens the full menu, with labels,
 * over the page; it closes with the same button, a tap on the page behind, Escape, a swipe to the left, or picking a
 * page. Dragging the rail to the right opens it. On a wide screen the menu is always open; on a phone there is a tab
 * bar, so this only ever shows between 700 and 1099px.
 */
export function useRail() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  // Picking a page closes the menu. Comparing in render, not in an effect, avoids a second paint with it still open.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // A drag can end anywhere on the page, so the end is heard on the window, not only on the menu.
  const onPointerDown = (e: ReactPointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
    const cancel = () => {
      start.current = null;
      window.removeEventListener("pointerup", end);
    };
    const end = (up: PointerEvent) => {
      window.removeEventListener("pointercancel", cancel);
      const from = start.current;
      start.current = null;
      if (!from) return;
      const dx = up.clientX - from.x;
      // Mostly sideways, so scrolling the menu up and down is not mistaken for a swipe.
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(up.clientY - from.y) * 1.5) return;
      setOpen(dx > 0);
    };
    window.addEventListener("pointerup", end, { once: true });
    window.addEventListener("pointercancel", cancel, { once: true });
  };

  return { open, setOpen, toggleRef, onPointerDown };
}

export function RailToggle({
  open,
  onToggle,
  toggleRef,
  controls,
}: {
  open: boolean;
  onToggle: () => void;
  toggleRef: React.RefObject<HTMLButtonElement | null>;
  controls: string;
}) {
  return (
    <button
      ref={toggleRef}
      type="button"
      className="rail-toggle"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={open ? "Collapse the menu" : "Expand the menu"}
      title={open ? "Collapse the menu" : "Expand the menu"}
      onClick={onToggle}
    >
      {open ? <ChevronsLeft size={18} aria-hidden="true" /> : <ChevronsRight size={18} aria-hidden="true" />}
      <span className="rail-toggle-lb">{open ? "Collapse" : "Expand"}</span>
    </button>
  );
}

export function RailBackdrop({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <div className="rail-backdrop" aria-hidden="true" onClick={onClose} /> : null;
}
