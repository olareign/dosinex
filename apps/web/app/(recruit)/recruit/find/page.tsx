import Link from "next/link";
import { AskForm } from "@/components/recruit/AskForm";
import { CandidateCard } from "@/components/recruit/CandidateCard";
import type { Stage } from "@/content/assessments";
import { filtersFromParams, filtersToParams, isEmptySearch, searchCandidates } from "@/content/discovery";
import { discoverableCandidates } from "@/lib/discovery";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring, recruiters } from "@/lib/store";

export const metadata = { title: "Search" };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PAGE_SIZE = 20;

export default async function RecruitSearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { email, recruiter, access } = await getRecruitContext();
  const filters = filtersFromParams(params);
  const page = Math.max(1, Number.parseInt(one(params.page), 10) || 1);
  const via = one(params.via);

  const [pool, shortlist, roleList] = access.active
    ? await Promise.all([
        discoverableCandidates(recruiter.isDemo),
        recruiters().shortlist(email),
        hiring().listRoles(email),
      ])
    : [[], [], []];
  const roles = roleList.filter((r) => !r.closedAt).map((r) => ({ id: r.id, title: r.title }));
  // Which roles each person is already in, so a card can say so instead of offering to add them again.
  const membership = new Map<string, { roleId: string; title: string; stage: Stage }[]>();
  for (const [r, members] of await Promise.all(
    roleList.map(async (r) => [r, await hiring().members(email, r.id)] as const),
  )) {
    for (const m of members)
      membership.set(m.slug, [...(membership.get(m.slug) ?? []), { roleId: r.id, title: r.title, stage: m.stage }]);
  }
  const matches = searchCandidates(pool, filters);
  const view = paginate(matches, page, PAGE_SIZE);
  const saved = new Set(shortlist.map((s) => s.slug));
  const search = filtersToParams(filters).toString();
  const pageHref = (n: number) => {
    const p = new URLSearchParams(search);
    if (one(params.q)) p.set("q", one(params.q));
    p.set("page", String(n));
    return `/recruit/find?${p.toString()}`;
  };

  return (
    <main className="rc-page">
      <h1 className="rc-title">Find professionals</h1>
      <AskForm initial={one(params.q)} disabled={!access.active} />

      <form className="rc-filters" method="get" action="/recruit/find" aria-label="Filters">
        <label>
          <span>Skills or keywords</span>
          <input
            className="sp-input"
            name="k"
            defaultValue={filters.keywords.join(", ")}
            placeholder="e.g. Node.js, PostgreSQL"
          />
        </label>
        <label>
          <span>Place</span>
          <input className="sp-input" name="place" defaultValue={filters.location} placeholder="e.g. Lagos" />
        </label>
        <label>
          <span>Min. years</span>
          <input
            className="sp-input"
            name="years"
            type="number"
            min={0}
            max={70}
            inputMode="numeric"
            defaultValue={filters.minYears ?? ""}
            placeholder="Any"
          />
        </label>
        <label className="rc-check">
          <input type="checkbox" name="open" value="1" defaultChecked={filters.openOnly} />
          <span>Open to work only</span>
        </label>
        <div className="rc-filter-actions">
          <button type="submit" className="sp-btn sp-btn--ghost" disabled={!access.active}>
            Apply filters
          </button>
          {!isEmptySearch(filters) && (
            <Link href="/recruit/find" className="sp-btn sp-btn--ghost">
              Clear
            </Link>
          )}
        </div>
      </form>

      {via && !isEmptySearch(filters) && (
        <p className="rc-via">
          {via === "ai"
            ? "The assistant turned your request into the filters above. Adjust them if it misread you."
            : "We searched for the words in your request. Adjust the filters above to refine it."}
        </p>
      )}

      {access.active && (
        <section aria-live="polite" aria-label="Results">
          <p className="rc-count-line">
            {view.total === 0
              ? pool.length === 0
                ? "No professionals have chosen to be found yet. Check back soon."
                : "Nobody matches all of that. Try fewer keywords, or remove the place or years."
              : `${view.total} professional${view.total === 1 ? "" : "s"}${isEmptySearch(filters) ? " you can find" : " match"}${view.pages > 1 ? `, showing ${view.from}–${view.to}` : ""}.`}
          </p>
          <ul className="rc-results">
            {view.items.map((m) => (
              <li key={m.candidate.slug}>
                <CandidateCard
                  match={m}
                  saved={saved.has(m.candidate.slug)}
                  search={search}
                  roles={roles}
                  inRoles={membership.get(m.candidate.slug) ?? []}
                />
              </li>
            ))}
          </ul>
          {view.pages > 1 && (
            <nav className="rc-pager" aria-label="Pages">
              {view.page > 1 && <Link href={pageHref(view.page - 1)}>Previous</Link>}
              <span>
                Page {view.page} of {view.pages}
              </span>
              {view.page < view.pages && <Link href={pageHref(view.page + 1)}>Next</Link>}
            </nav>
          )}
        </section>
      )}
    </main>
  );
}
