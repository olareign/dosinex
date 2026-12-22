import Link from "next/link";
import { RecruiterTag } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { LocalTime } from "@/components/cms/LocalTime";
import { PAGE_SIZE, recruitersQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { adminHiring } from "@/lib/store";

export const metadata = { title: "Recruiters" };

export default async function AdminRecruiters({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("recruiters.view");
  const query = recruitersQuery(await searchParams);
  const { rows, total } = await adminHiring().recruiters({ ...query, pageSize: PAGE_SIZE }, new Date());
  const filtered = Boolean(query.q || query.status);

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Recruiters</h1>
          <p>Hiring accounts, their plan, and what they have set up.</p>
        </div>
      </header>

      <form className="ad-filters" method="get" role="search" aria-label="Filter recruiters">
        <label className="ad-field ad-field--grow">
          <span>Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder="Name, company or email"
          />
        </label>
        <label className="ad-field">
          <span>Access</span>
          <select className="ad-select" name="status" defaultValue={query.status ?? ""}>
            <option value="">Any access</option>
            <option value="trial">Free trial</option>
            <option value="paid">Paid</option>
            <option value="ended">Access ended</option>
            <option value="suspended">Suspended</option>
          </select>
        </label>
        <button type="submit" className="sp-btn sp-btn--primary sp-btn--sm">
          Apply
        </button>
        {filtered && (
          <Link href="/admin/recruiters" className="ad-more">
            Clear
          </Link>
        )}
      </form>

      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Recruiter</th>
              <th scope="col">Access</th>
              <th scope="col">Joined</th>
              <th scope="col">Roles</th>
              <th scope="col">Assessments</th>
              <th scope="col">Invited</th>
              <th scope="col">
                <span className="sp-visually-hidden">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td data-label="Recruiter">
                  <Link href={`/admin/recruiters/${r.id}`} className="ad-name">
                    {r.name}
                  </Link>
                  <small>
                    {r.company} · {r.email}
                  </small>
                </td>
                <td data-label="Access">
                  <RecruiterTag status={r.status} />
                </td>
                <td data-label="Joined">
                  <LocalTime iso={r.createdAt} format="date" />
                </td>
                <td data-label="Roles">{r.roles}</td>
                <td data-label="Assessments">{r.assessments}</td>
                <td data-label="Invited">{r.invited}</td>
                <td className="ad-row-action">
                  <Link href={`/admin/recruiters/${r.id}`} className="sp-btn sp-btn--sm">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="ad-empty-cell">
                  {filtered ? "No recruiter matches those filters." : "Nobody has opened a hiring account yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/recruiters"
        params={{ q: query.q, status: query.status }}
        page={query.page}
        pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        noun="recruiters"
      />
    </>
  );
}
