"use client";

import { useEffect, useRef } from "react";

/*
 * Loose circles laid over one another. Colour sits at the rim and fades to nothing in the middle, so it reads as a ring
 * of light. It drifts while Recall listens and turns faster while an answer is being written. The cue card draws the
 * same one (apps/recall-extension/src/card.ts), which cannot share code with a page.
 */
const TAU = Math.PI * 2;
type Loop = [tint: string, solid: number, way: number, start: number, off: number, size: number];
const LIGHTS: Loop[] = [
  ["#22b8f0", 1, -0.6, 1.1, 0.085, 0.98],
  ["#e0529c", 1, -0.8, 4.9, 0.08, 1],
  ["#6d4bff", 1, 0.9, 2.7, 0.085, 1],
  ["#ff5a3c", 1, 0.7, 6, 0.075, 0.98],
  ["#ffffff", 0.5, 0.6, 3.3, 0.03, 0.95],
];
const EDGES: Loop[] = [
  ["#ff7a5c", 1, 1.1, 2.9, 0.1, 1],
  ["#5cc8ff", 1, -0.9, 4, 0.095, 1.01],
  ["#b79cff", 1, 0.8, 1.9, 0.1, 0.99],
  ["#ffffff", 1, -0.5, 0.9, 0.05, 0.96],
];
function loop(mid: number, r: number, turn: number, [, , way, start, off, size]: Loop) {
  const p = turn * way + start;
  const path = new Path2D();
  const x = mid + Math.cos(p) * r * off * 1.6;
  const y = mid + Math.sin(p) * r * off * 1.6;
  for (let s = 0; s <= 120; s++) {
    const a = (s / 120) * TAU;
    const wave = 1 + off * 0.8 * Math.sin(2 * a + p * 1.3) + off * 0.55 * Math.sin(3 * a - p * 0.9);
    path[s ? "lineTo" : "moveTo"](x + r * size * wave * Math.cos(a), y + r * size * wave * Math.sin(a));
  }
  path.closePath();
  return { path, x, y };
}
function draw(el: HTMLCanvasElement, turn: number, dark: boolean) {
  const size = el.clientWidth;
  const g = el.getContext("2d");
  if (!size || !g) return;
  const sharp = Math.min(2, devicePixelRatio || 1);
  const wide = Math.round(size * sharp);
  if (el.width !== wide) el.width = el.height = wide;
  const small = size < 80;
  const mid = size / 2;
  const r = size * 0.375 * (1 + 0.012 * Math.sin(turn * 2.2));
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
  g.clearRect(0, 0, size, size);
  g.globalCompositeOperation = dark ? "screen" : "source-over";
  for (const one of LIGHTS) {
    const [tint, solid, , , , big] = one;
    // White light says nothing on a white page.
    if (!dark && tint === "#ffffff") continue;
    const { path, x, y } = loop(mid, r, turn, one);
    const glow = g.createRadialGradient(mid, mid, r * (small ? 0.5 : 0.62), x, y, r * big * 1.06);
    for (const [at, see] of [
      [0, "00"],
      [0.45, "1a"],
      [0.8, "73"],
      [1, "e6"],
    ] as const)
      glow.addColorStop(at, tint + see);
    g.globalAlpha = solid * (dark ? 0.85 : 0.62);
    g.fillStyle = glow;
    g.fill(path);
    g.globalAlpha = 0.75;
    g.strokeStyle = tint;
    g.lineWidth = small ? 0.6 : 1;
    g.stroke(path);
  }
  for (const one of small ? EDGES.slice(0, 2) : EDGES) {
    g.globalAlpha = dark ? 0.8 : 0.7;
    g.strokeStyle = !dark && one[0] === "#ffffff" ? "#5a31f4" : one[0];
    g.lineWidth = small ? 0.6 : 1.1;
    g.stroke(loop(mid, r, turn, one).path);
  }
}

export function Spiral({ busy, still, className = "" }: { busy: boolean; still: boolean; className?: string }) {
  const box = useRef<HTMLCanvasElement>(null);
  const mood = useRef({ busy, still });
  useEffect(() => {
    mood.current = { busy, still };
  }, [busy, still]);
  useEffect(() => {
    const el = box.current!;
    // In the floating window it runs on that window's clock.
    const w = el.ownerDocument.defaultView ?? window;
    const calm = w.matchMedia("(prefers-reduced-motion: reduce)");
    const dark = () => el.ownerDocument.documentElement.dataset.theme === "dark";
    let was = 0;
    let turn = 0;
    let pace = 0.0005;
    let next = 0;
    const step = (now: number) => {
      const dt = was ? Math.min(60, now - was) : 0;
      was = now;
      const to = mood.current.still ? 0 : mood.current.busy ? 0.0024 : 0.0007;
      pace += (to - pace) * Math.min(1, dt / 400);
      turn += dt * pace;
      draw(el, turn, dark());
      if (!calm.matches) next = w.requestAnimationFrame(step);
    };
    const go = () => {
      w.cancelAnimationFrame(next);
      next = w.requestAnimationFrame(step);
    };
    go();
    // Standing still, it is only drawn again when its size or the colours of the page change.
    const size = new ResizeObserver(go);
    size.observe(el);
    const theme = new MutationObserver(go);
    theme.observe(el.ownerDocument.documentElement, { attributeFilter: ["data-theme"] });
    calm.addEventListener("change", go);
    return () => {
      w.cancelAnimationFrame(next);
      size.disconnect();
      theme.disconnect();
      calm.removeEventListener("change", go);
    };
  }, []);
  return <canvas ref={box} className={`spiral ${className}`} aria-hidden />;
}
