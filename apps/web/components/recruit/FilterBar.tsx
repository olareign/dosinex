"use client";

import { LayoutGrid, List, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

export type Segment = {
  /** The value written to `?{segKey}=`; empty for "All". */
  value: string;
  label: string;
  count?: number;
  /** A red count: these need the recruiter now (the colour rule). */
  urgent?: boolean;
};

/**
 * The one filter bar every list uses: segments with counts, a search box, a sort menu and, where it helps, a list or
 * grid view. Everything lives in the address, so a view can be reloaded, shared and opened in a new tab.
 */
export function FilterBar({
  segments,
  segKey = "f",
  searchPlaceholder,
  sorts,
  views = false,
  defaultView = "list",
}: {
  segments: Segment[];
  segKey?: string;
  searchPlaceholder: string;
  sorts: { value: string; label: string }[];
  views?: boolean;
  defaultView?: "list" | "grid";
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const href = (changes: Record<string, string>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    p.delete("page");
    const q = p.toString();
    return q ? `${path}?${q}` : path;
  };
  const go = (changes: Record<string, string>) => start(() => router.replace(href(changes), { scroll: false }));
  const current = params.get(segKey) ?? "";
  const view = params.get("view") ?? defaultView;

  return (
    <div className="fb" aria-busy={pending}>
      <nav className="fb-seg" aria-label="Filter">
        {segments.map((s) => (
          <Link
            key={s.value || "all"}
            href={href({ [segKey]: s.value })}
            scroll={false}
            aria-current={current === s.value ? "true" : undefined}
          >
            {s.label}
            {s.count !== undefined && <i className={s.urgent && s.count > 0 ? "fb-red" : undefined}>{s.count}</i>}
          </Link>
        ))}
      </nav>
      <label className="fb-search">
        <Search size={15} aria-hidden="true" />
        <span className="sp-visually-hidden">Search</span>
        <input
          type="search"
          defaultValue={params.get("s") ?? ""}
          placeholder={searchPlaceholder}
          maxLength={100}
          onChange={(e) => {
            const v = e.target.value;
            clearTimeout(timer.current);
            timer.current = setTimeout(() => go({ s: v }), 300);
          }}
        />
      </label>
      <label className="fb-sort">
        <span>Sort</span>
        <select value={params.get("sort") ?? ""} onChange={(e) => go({ sort: e.target.value })}>
          {sorts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {views && (
        <div className="fb-view" role="group" aria-label="View">
          <Link
            href={href({ view: "list" })}
            scroll={false}
            aria-label="List view"
            aria-current={view === "list" ? "true" : undefined}
          >
            <List size={16} aria-hidden="true" />
          </Link>
          <Link
            href={href({ view: "grid" })}
            scroll={false}
            aria-label="Grid view"
            aria-current={view === "grid" ? "true" : undefined}
          >
            <LayoutGrid size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
    </div>
  );
}
