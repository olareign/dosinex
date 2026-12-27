import { type ImportRecord, type Item, ITEM_KIND_LABEL, ItemKind, type MemoryCounts, type Page } from "@dosinex/recall";
import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AddItem, DeleteMemory, Imports, KeepAll, MemoryItem } from "@/components/memory";
import { Pager } from "@/components/pager";
import { load } from "@/lib/session";

export const metadata: Metadata = { title: "My memory" };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function MemoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const [counts, imports] = await Promise.all([
    load<MemoryCounts>("/v1/memory/counts"),
    load<ImportRecord[]>("/v1/memory/imports"),
  ]);
  const asked = one(q.state);
  // Straight to what needs a decision, when there is something.
  const state =
    asked === "all" || asked === "kept" || asked === "waiting"
      ? asked
      : counts.waiting || !counts.kept
        ? "waiting"
        : "kept";
  const kind = ItemKind.safeParse(one(q.kind)).data ?? "";
  const search = one(q.search).slice(0, 100);
  const query = { state, kind, search };
  const params = new URLSearchParams({
    ...(state !== "all" && { state }),
    ...(kind && { kind }),
    ...(search && { search }),
    page: one(q.page) || "1",
  });
  const list = await load<Page<Item>>(`/v1/memory/items?${params}`);
  const working = imports.some((i) => i.status === "queued" || i.status === "sorting");
  const tabs = [
    ["waiting", "To check", counts.waiting],
    ["kept", "Kept", counts.kept],
    ["all", "All", counts.all],
  ] as const;

  return (
    <div className="stack wide">
      <div className="row" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
        <div className="stack tight" style={{ gap: 6 }}>
          <h1>{state === "kept" && kind === "story" ? "My stories" : "My memory"}</h1>
          <p className="mut">Recall uses only what you keep.</p>
        </div>
        <div className="btns full">
          <AddItem />
          <Link className="btn primary" href="/memory/add">
            <Plus size={18} aria-hidden /> Add history
          </Link>
        </div>
      </div>
      <div className="two" style={{ alignItems: "start" }}>
        <section className="stack" aria-label="Items">
          <nav className="seg" aria-label="Which items">
            {tabs.map(([v, text, n]) => (
              <Link key={v} href={`/memory?state=${v}`} aria-current={v === state ? "page" : undefined}>
                {text} ({n})
              </Link>
            ))}
          </nav>
          <form className="filter" action="/memory">
            <input type="hidden" name="state" value={state} />
            <input
              className="input"
              name="search"
              defaultValue={search}
              maxLength={100}
              placeholder="Search your memory"
              aria-label="Search your memory"
            />
            <select className="input" name="kind" defaultValue={kind} aria-label="Kind">
              <option value="">Every kind</option>
              {ItemKind.options.map((k) => (
                <option key={k} value={k}>
                  {ITEM_KIND_LABEL[k]}
                </option>
              ))}
            </select>
            <button className="btn" type="submit">
              <Search size={17} aria-hidden /> Search
            </button>
          </form>
          {state === "waiting" && list.items.length > 1 && (
            <KeepAll ids={list.items.filter((i) => !i.checkReason).map((i) => i.id)} />
          )}
          {list.items.map((i) => (
            <MemoryItem key={i.id} item={i} />
          ))}
          {!list.items.length && (
            <div className="card stack tight">
              <h2>
                {search || kind
                  ? "Nothing matches"
                  : working
                    ? "Recall is sorting your history"
                    : state === "waiting" && counts.kept
                      ? "All checked"
                      : "Nothing here yet"}
              </h2>
              <p className="mut">
                {search || kind
                  ? "Try another word, or look at every kind."
                  : working
                    ? "New items show here by themselves."
                    : state === "waiting" && counts.kept
                      ? "Every item has your answer. You are ready to practise."
                      : "Bring a CV, or paste what your AI app knows about you."}
              </p>
              <div className="btns">
                {search || kind ? (
                  <Link className="btn" href={`/memory?state=${state}`}>
                    Clear the search
                  </Link>
                ) : counts.kept && !working ? (
                  <Link className="btn primary" href="/practice">
                    Start a practice
                  </Link>
                ) : (
                  !working && (
                    <Link className="btn primary" href="/memory/add">
                      Add history
                    </Link>
                  )
                )}
              </div>
            </div>
          )}
          <Pager path="/memory" query={query} {...list} />
        </section>
        <aside className="stack">
          <Imports imports={imports} />
          {(counts.all > 0 || imports.length > 0) && <DeleteMemory />}
        </aside>
      </div>
    </div>
  );
}
