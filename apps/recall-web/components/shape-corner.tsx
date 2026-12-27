"use client";

import { useEffect, useRef } from "react";
import { KEPT, readShape, type Shape, within } from "@/lib/shape";

const STEP = 24;
const read = () => {
  try {
    return readShape(localStorage.getItem(KEPT));
  } catch {
    return null;
  }
};
const keep = (s: Shape | null) => {
  try {
    if (s) localStorage.setItem(KEPT, JSON.stringify(s));
    else localStorage.removeItem(KEPT);
  } catch {
    // Then the size lasts for this recording.
  }
};
/** The size goes on the card itself, so dragging draws nothing else again and the recording is not disturbed. */
const paint = (card: HTMLElement, s: Shape | null) => {
  card.toggleAttribute("data-shaped", s !== null);
  card.style.setProperty("--w", s ? `${s.w}px` : null);
  card.style.setProperty("--h", s ? `${s.h}px` : null);
};
const sizeOf = (card: HTMLElement): Shape => ({ w: card.offsetWidth, h: card.offsetHeight });

/** The corner that changes the size of the card it sits in. */
export function ShapeCorner() {
  const corner = useRef<HTMLButtonElement>(null);
  const held = useRef<{ x: number; y: number; from: Shape } | null>(null);
  useEffect(() => {
    paint(corner.current!.parentElement!, read());
  }, []);
  return (
    <button
      ref={corner}
      type="button"
      className="lcorner"
      aria-label="Change the size of the script. Use the arrow keys"
      title="Drag to change the size. Press twice for the usual size"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = { x: e.clientX, y: e.clientY, from: sizeOf(e.currentTarget.parentElement!) };
      }}
      onPointerMove={(e) => {
        const h = held.current;
        if (!h || Math.hypot(e.clientX - h.x, e.clientY - h.y) < 3) return;
        // The card stays in the middle, so its edge follows the pointer when it grows by twice as much.
        paint(
          e.currentTarget.parentElement!,
          within({ w: h.from.w + (e.clientX - h.x) * 2, h: h.from.h + e.clientY - h.y }),
        );
      }}
      onPointerUp={(e) => {
        const card = e.currentTarget.parentElement!;
        if (held.current && card.hasAttribute("data-shaped")) keep(within(sizeOf(card)));
        held.current = null;
      }}
      onPointerCancel={(e) => {
        held.current = null;
        paint(e.currentTarget.parentElement!, read());
      }}
      onDoubleClick={(e) => {
        keep(null);
        paint(e.currentTarget.parentElement!, null);
      }}
      onKeyDown={(e) => {
        const by = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
        if (!by) return;
        e.preventDefault();
        const card = e.currentTarget.parentElement!;
        const { w, h } = sizeOf(card);
        paint(card, within({ w: w + by[0]!, h: h + by[1]! }));
        keep(within(sizeOf(card)));
      }}
    />
  );
}
