"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Sort and "Show" for the results. They live in the address, so a view can be reloaded or shared. */
export function ResultControls() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const set = (key: string, value: string) => {
    const p = new URLSearchParams(params.toString());
    if (value) p.set(key, value);
    else p.delete(key);
    p.delete("page");
    router.replace(`${path}?${p.toString()}`, { scroll: false });
  };
  return (
    <div className="tl-ctl">
      <label>
        <span>Sort</span>
        <select value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}>
          <option value="">Best match</option>
          <option value="years">Most experience</option>
          <option value="name">Name</option>
        </select>
      </label>
      <label>
        <span>Show</span>
        <select value={params.get("show") ?? ""} onChange={(e) => set("show", e.target.value)}>
          <option value="">Everyone</option>
          <option value="free">Not in a role yet</option>
        </select>
      </label>
    </div>
  );
}
