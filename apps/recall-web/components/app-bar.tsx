"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useFeedback } from "./feedback";

type Nav = EventTarget & { canGoBack: boolean; canGoForward: boolean };
const nav = () => (globalThis as { navigation?: Nav }).navigation;

/** A call or a recording asks before the page closes. Going back closes it too, so it is asked in the same way. */
function unfinished(): boolean {
  const e = new Event("beforeunload", { cancelable: true });
  dispatchEvent(e);
  return e.defaultPrevented;
}

/** The desktop app has no browser around it, so Back and Forward are here. Everywhere else this is not shown. */
export function AppBar() {
  const path = usePathname();
  const { confirm } = useFeedback();
  const [can, setCan] = useState({ back: false, on: false });
  useEffect(() => {
    const read = () => setCan({ back: nav()?.canGoBack ?? history.length > 1, on: nav()?.canGoForward ?? false });
    read();
    nav()?.addEventListener("currententrychange", read);
    return () => nav()?.removeEventListener("currententrychange", read);
  }, [path]);
  // The start card is the first page; the quick window has no room.
  if (path === "/quick" || path === "/start") return null;
  const go = async (by: 1 | -1) => {
    if (
      unfinished() &&
      !(await confirm({
        title: "Leave this page?",
        body: "Something here is not finished, such as a call or a recording.",
        yes: "Leave",
        danger: true,
      }))
    )
      return;
    history.go(by);
  };
  return (
    <div className="appbar" role="group" aria-label="Move between pages">
      <button type="button" disabled={!can.back} onClick={() => void go(-1)}>
        <ArrowLeft size={18} aria-hidden /> Back
      </button>
      <button type="button" disabled={!can.on} aria-label="Forward" title="Forward" onClick={() => void go(1)}>
        <ArrowRight size={18} aria-hidden />
      </button>
    </div>
  );
}
