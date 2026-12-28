import type { Page } from "@playwright/test";

/** Everything a person would call crooked: out of the page, cut off, on top of one another, or not on one line. */
export const faults = (p: Page) =>
  p.evaluate(() => {
    const out: string[] = [];
    const W = document.documentElement.clientWidth;
    const name = (e: Element) =>
      `${e.tagName.toLowerCase()}.${(e.getAttribute("class") ?? "").slice(0, 30)} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 30)}"`;
    const root = document.querySelector(".cs") ?? document.querySelector(".main")!;
    const all = [...root.querySelectorAll<HTMLElement>("*")].filter(
      (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest("svg,.sr,pre"),
    );
    if (document.documentElement.scrollWidth > innerWidth)
      out.push(`page scrolls sideways by ${document.documentElement.scrollWidth - innerWidth}`);
    for (const e of all) {
      const b = e.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (b.left < -0.5 || b.right > W + 0.5)
        out.push(`outside ${Math.round(b.left)}..${Math.round(b.right)} ${name(e)}`);
      const cs = getComputedStyle(e);
      if (
        cs.overflowX !== "visible" &&
        cs.overflowX !== "auto" &&
        cs.textOverflow !== "ellipsis" &&
        e.scrollWidth > e.clientWidth + 1 &&
        !e.matches("input,select,textarea,.switch")
      )
        out.push(`cut ${name(e)}`);
    }
    const hits = all.filter((e) => e.matches("button,a,input,select,textarea"));
    for (let i = 0; i < hits.length; i++)
      for (let j = i + 1; j < hits.length; j++) {
        const [a, b] = [hits[i]!, hits[j]!];
        if (a.contains(b) || b.contains(a)) continue;
        // What slides under the controls at the foot is reached by scrolling.
        if (!!a.closest(".cs-foot") !== !!b.closest(".cs-foot")) continue;
        const [x, y] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        if (
          Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 &&
          Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1
        )
          out.push(`on top of each other: ${name(a)} / ${name(b)}`);
      }
    // A picture sits in the middle of its button.
    for (const b of hits.filter((e) => e.tagName === "BUTTON" || e.matches("a.btn"))) {
      const s = b.querySelector("svg");
      if (!s) continue;
      const [x, y] = [b.getBoundingClientRect(), s.getBoundingClientRect()];
      if (x.height < 70 && Math.abs(x.top + x.height / 2 - (y.top + y.height / 2)) > 1.5)
        out.push(`icon off centre by ${(x.top + x.height / 2 - (y.top + y.height / 2)).toFixed(1)} ${name(b)}`);
    }
    // Buttons in one bar share a height and a line.
    for (const bar of root.querySelectorAll(".calldock,.cs-pages")) {
      const t = new Set(
        [...bar.querySelectorAll("button")]
          .filter((x) => x.checkVisibility())
          .map((x) => Math.round(x.getBoundingClientRect().top * 2) + "/" + Math.round(x.offsetHeight)),
      );
      if (t.size > 1) out.push(`uneven ${bar.className}: ${[...t].join(" ")}`);
    }
    const small = innerWidth < 700 ? hits.filter((e) => e.tagName === "BUTTON" && e.offsetHeight < 40).map(name) : [];
    for (const s of small) out.push(`small target ${s}`);
    return [...new Set(out)];
  });
