import type { ReactNode } from "react";

/** The preview must look like the live page, which keeps its own type (see .pub-type in app.css). */
export default function PreviewLayout({ children }: { children: ReactNode }) {
  return <div className="pub-type">{children}</div>;
}
