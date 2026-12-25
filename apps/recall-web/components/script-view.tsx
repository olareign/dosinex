"use client";

import { type RefObject, memo, useEffect, useRef } from "react";
import type { Script } from "@/lib/script";

/** How far down the window the line being read sits: high, to keep the eyes near the camera. */
const READ_AT = 0.3;
/** Someone who scrolls by hand is left alone this long. */
const BY_HAND = 2500;

const Words = memo(function Words({ script }: { script: Script }) {
  const parts = Array.from({ length: script.parts }, (_, p) => script.lines.filter((l) => l.part === p));
  return parts.map((lines, p) => (
    <p key={p}>
      {lines.flatMap((l) =>
        l.text.split(/\s+/).map((w, i) => (
          <span key={l.from + i} data-word={l.from + i}>
            {w}{" "}
          </span>
        )),
      )}
    </p>
  ));
});

/**
 * The whole script, at a size for reading. The words turn yellow as they are said, and it scrolls by itself, always
 * gliding: the place it scrolls to is worked out between the lines, so it never jumps from one to the next.
 */
export function ScriptView({
  script,
  place,
  jump,
}: {
  script: Script;
  place: RefObject<number>;
  jump: (word: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const byHand = useRef(0);
  useEffect(() => {
    const el = box.current!;
    const words = [...el.querySelectorAll<HTMLElement>("[data-word]")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rows: { from: number; top: number }[] = [];
    const measure = () => {
      rows = [];
      words.forEach((w, i) => {
        if (rows.at(-1)?.top !== w.offsetTop) rows.push({ from: i, top: w.offsetTop });
      });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    let done = 0;
    let top = 0;
    let last = performance.now();
    let frame = 0;
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      const at = place.current;
      const upTo = Math.min(words.length, Math.floor(at));
      for (; done < upTo; done++) words[done]!.classList.add("done");
      for (; done > upTo; done--) words[done - 1]!.classList.remove("done");
      const passed = Math.min(100, time - last);
      last = time;
      if (time - byHand.current < BY_HAND) {
        top = el.scrollTop;
        return;
      }
      const n = Math.max(
        0,
        rows.findLastIndex((r) => r.from <= at),
      );
      const row = rows[n];
      if (!row) return;
      const next = rows[n + 1];
      const through = next && !still ? (at - row.from) / (next.from - row.from) : 0;
      const y = row.top + through * ((next?.top ?? row.top) - row.top) - el.clientHeight * READ_AT;
      const goal = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, y));
      top += still ? goal - top : (goal - top) * (1 - Math.exp(-passed / 350));
      if (Math.abs(el.scrollTop - top) >= 0.5) el.scrollTop = top;
    };
    frame = requestAnimationFrame(draw);
    const hold = () => (byHand.current = performance.now());
    el.addEventListener("wheel", hold, { passive: true });
    el.addEventListener("touchmove", hold, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      el.removeEventListener("wheel", hold);
      el.removeEventListener("touchmove", hold);
    };
  }, [script, place]);
  return (
    <div
      ref={box}
      className="script"
      role="region"
      aria-label="Your script"
      onClick={(e) => {
        const word = (e.target as HTMLElement).closest<HTMLElement>("[data-word]")?.dataset.word;
        if (word === undefined) return;
        byHand.current = 0;
        jump(Number(word));
      }}
    >
      <Words script={script} />
    </div>
  );
}
