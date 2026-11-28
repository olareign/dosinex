"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

/** Search and sort for a role's people. They live in the address so the view survives a reload. */
export function RoleTools() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A pending search is cancelled when the page goes away, so it cannot change a page the person already left.
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (key: string, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    start(() => router.replace(`${path}?${p.toString()}`, { scroll: false }));
  };
  const typed = (value: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set("s", value), 300);
  };
  return (
    <div className="hr-tools" aria-busy={pending}>
      <label>
        <span>Search</span>
        <input
          type="search"
          defaultValue={params.get("s") ?? ""}
          placeholder="Name or skill"
          onChange={(e) => typed(e.target.value)}
          aria-label="Search this role by name or skill"
        />
      </label>
      <label>
        <span>Sort</span>
        <select value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}>
          <option value="">Waiting longest</option>
          <option value="name">Name</option>
          <option value="recent">Newest first</option>
        </select>
      </label>
    </div>
  );
}
