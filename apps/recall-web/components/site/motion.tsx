"use client";

import { useEffect } from "react";

const EACH: [string, ("l" | "r")?][] = [
  [".facts>div"],
  [".sh"],
  [".sc>div:not(.sg,.orb,.cvs)"],
  [".mi:nth-of-type(odd)", "l"],
  [".mi:nth-of-type(even)", "r"],
  [".sg"],
  [".duo>div"],
  [".wy>img:first-child", "l"],
  [".wy>div", "r"],
  [".sl"],
  [".cur"],
  [".tk"],
  [".fr"],
  [".fqw>div:first-child"],
  ["details"],
  [".cta"],
  [".md li"],
  [".fg>*"],
];

/**
 * Eases each card in as it comes into view. The page is complete without it: only what is still below the screen is
 * hidden first, so nothing already read disappears, and a visitor who asked for less movement gets none.
 */
export function Motion() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const all = (q: string) => [...document.querySelectorAll<HTMLElement>(`.lp :is(${q})`)];
    const below = (e: Element) => e.getBoundingClientRect().top > innerHeight;
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target }) => {
          if (!isIntersecting) return;
          target.classList.add("in");
          target.classList.remove("wait");
          if (target.matches(".fan")) setTimeout(() => target.classList.add("done"), 1400);
          seen.unobserve(target);
        }),
      { threshold: 0.18, rootMargin: "0px 0px -6% 0px" },
    );
    for (const [q, side] of EACH)
      for (const e of all(q).filter(below)) {
        const among = [...e.parentElement!.children].filter((x) => x.matches(q)).indexOf(e);
        e.classList.add("rv", ...(side ? [side] : []));
        e.style.setProperty("--dl", `${among * 0.11}s`);
        seen.observe(e);
      }
    for (const e of all(".fan,.orb,.cvs").filter(below)) {
      e.classList.add("wait");
      seen.observe(e);
    }
    return () => seen.disconnect();
  }, []);
  return null;
}
