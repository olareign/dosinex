import Link from "next/link";
import { Pager } from "@/components/admin/Pager";
import { LocalTime } from "@/components/cms/LocalTime";
import { PAGE_SIZE, textQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { adminAccounts } from "@/lib/store";

export default async function AdminHistory({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("history.view");
  const query = textQuery(await searchParams);
  const { rows, total } = await adminAccounts().history({ ...query, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Admin history</h1>
          <p>Every admin sign-in and change, with who did it and when. Nobody can edit or delete it.</p>
        </div>
      </header>
      <form className="ad-filters" method="get" role="search" aria-label="Search admin history">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder="Admin, person, page or what was done"
          />
        </label>
        <button type="submit" className="sp-btn">
          Search
        </button>
        {query.q && (
          <Link href="/admin/history" className="ad-more">
            Clear
          </Link>
        )}
      </form>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">What was done</th>
              <th scope="col">To</th>
              <th scope="col">By</th>
              <th scope="col">When</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.id}>
                <td data-label="What was done">
                  <b>{h.detail}</b>
                </td>
                <td data-label="To">{h.target || "—"}</td>
                <td data-label="By">
                  <span>
                    {h.adminName}
                    <small>{h.adminEmail}</small>
                  </span>
                </td>
                <td data-label="When">
                  <LocalTime iso={h.at} format="datetime" />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="ad-empty-cell">
                  {query.q ? "Nothing matches that search." : "Nothing has been recorded yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/history"
        params={{ q: query.q }}
        page={Math.min(query.page, pages - 1)}
        pages={pages}
        total={total}
        noun={total === 1 ? "entry" : "entries"}
      />
    </>
  );
}
