import type { ReactNode } from "react";

/** Short facts side by side, set apart by space alone. They wrap whole, never mid-fact. */
export function Meta({ items }: { items: ReactNode[] }) {
  return (
    <span className="ad-meta">
      {items.filter(Boolean).map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </span>
  );
}
