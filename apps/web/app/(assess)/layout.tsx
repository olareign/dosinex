import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/styles/hiring.css";
import "@/styles/tasks.css";

export const metadata: Metadata = {
  title: { default: "Assessment", template: "%s · Dosinex" },
  robots: { index: false, follow: false },
};

/** A focused frame for taking an assessment: no dashboard menu, nothing to wander off to. */
export default function AssessLayout({ children }: { children: ReactNode }) {
  return children;
}
