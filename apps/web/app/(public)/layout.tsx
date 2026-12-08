import type { ReactNode } from "react";

/** A visitor's page keeps the type its design was drawn with; the app's newer fonts stop here. */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <div className="pub-type">{children}</div>;
}
