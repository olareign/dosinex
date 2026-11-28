"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Search and sort for a role's people. They live in the address so the view survives a reload. */
export function RoleTools() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const set = (key: string, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  };
  return (
    <div className="hr-tools">
      <label>
        <span>Search</span>
        <input
          type="search"
          defaultValue={params.get("s") ?? ""}
          placeholder="Name or skill"
          onChange={(e) => set("s", e.target.value)}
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
