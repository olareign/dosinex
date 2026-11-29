"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * On a tablet the menu is an icon rail and a group (Roles, Your content) opens as a small card beside it. That card
 * behaves like every other menu: it closes on a tap outside, on Escape (focus goes back to its button), when a link
 * in it is chosen or the page changes, and it never starts open over the page. On phones and desktops the same groups
 * are plain expanders inside the menu, so nothing here runs there.
 */
const TABLET = "(min-width: 700px) and (max-width: 1099px)";

export function RailFlyouts({ rail, groups, expanded }: { rail: string; groups: string; expanded: boolean }) {
  const path = usePathname();

  useEffect(() => {
    const collapsed = () => window.matchMedia(TABLET).matches && !expanded;
    const openGroups = () => [...document.querySelectorAll<HTMLDetailsElement>(`${rail} ${groups}[open]`)];
    const closeAll = (except?: Element | null) => {
      for (const d of openGroups()) if (!except || !d.contains(except)) d.open = false;
    };
    if (collapsed()) closeAll();

    const onDown = (e: PointerEvent) => {
      if (collapsed()) closeAll(e.target as Element);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !collapsed()) return;
      const open = openGroups();
      if (!open.length) return;
      closeAll();
      open[0]!.querySelector("summary")?.focus();
    };
    // Opening one group closes any other, so two cards never stack.
    const onToggle = (e: Event) => {
      const d = e.target as HTMLDetailsElement;
      if (collapsed() && d.open && d.matches(groups)) for (const o of openGroups()) if (o !== d) o.open = false;
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("toggle", onToggle, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("toggle", onToggle, true);
    };
  }, [rail, groups, expanded, path]);

  return null;
}
