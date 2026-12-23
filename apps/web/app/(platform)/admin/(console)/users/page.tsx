import { can } from "@dosinex/shared";
import Link from "next/link";
import { Meta } from "@/components/admin/Meta";
import { PlanTag, StatusTag } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { LocalTime } from "@/components/cms/LocalTime";
import { filterAccounts, listAccounts, withoutContact } from "@/lib/admin";
import { paginate, usersQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export default async function AdminUsers({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { role } = await requireAdmin("users.view");
  const open = can(role, "users.open");
  const query = usersQuery(await searchParams);
  const rows = await listAccounts();
  // Taken out before searching too, or a search could still confirm someone's email.
  const all = open ? rows : withoutContact(rows);
  const { page, ...filters } = query;
  const found = filterAccounts(all, filters);
  const view = paginate(found, page);
  const params = { q: query.q, plan: query.plan, status: query.status };

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Users</h1>
          <p>
            {open
              ? "Everyone with an account. Open one to help them."
              : "Everyone with an account, and the plan they are on."}
          </p>
        </div>
      </header>

      <form className="ad-filters" method="get" role="search" aria-label="Filter users">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder={open ? "Name, email, address or headline" : "Name or page address"}
          />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Plan</span>
          <select className="ad-select" name="plan" defaultValue={query.plan ?? ""}>
            <option value="">Any plan</option>
            <option value="free">Free</option>
            <option value="pro">Pro</option>
          </select>
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Page</span>
          <select className="ad-select" name="status" defaultValue={query.status ?? ""}>
            <option value="">Any status</option>
            <option value="live">Published</option>
            <option value="changes">Published, edits waiting</option>
            <option value="unpublished">Not published</option>
            <option value="suspended">Suspended</option>
          </select>
        </label>
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {(query.q || query.plan || query.status) && (
          <Link href="/admin/users" className="ad-more">
            Clear
          </Link>
        )}
      </form>

      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col">Plan</th>
              <th scope="col">Page</th>
              <th scope="col">Joined</th>
              {open && (
                <>
                  <th scope="col">Content</th>
                  <th scope="col">Enquiries</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {view.rows.map((r) => (
              <tr key={r.slug}>
                <td data-label="Account">
                  {open ? (
                    <Link href={`/admin/users/${r.slug}`} className="ad-name ad-name--row">
                      {r.name}
                    </Link>
                  ) : (
                    <b>{r.name}</b>
                  )}
                  <small>
                    <Meta items={[open && r.email, `/${r.slug}`]} />
                  </small>
                </td>
                <td data-label="Plan">
                  <PlanTag plan={r.plan} />
                </td>
                <td data-label="Page">
                  <StatusTag status={r.status} />
                </td>
                <td data-label="Joined">
                  <LocalTime iso={r.createdAt} format="date" />
                </td>
                {open && (
                  <>
                    <td data-label="Content">
                      {count(r.projects, "project")}, {count(r.certifications, "certificate")}
                    </td>
                    <td data-label="Enquiries">
                      {r.leads}
                      {r.unread > 0 && <span className="ad-unread">{r.unread} unread</span>}
                    </td>
                  </>
                )}
              </tr>
            ))}
            {view.rows.length === 0 && (
              <tr>
                <td colSpan={open ? 6 : 4} className="ad-empty-cell">
                  No account matches those filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/users"
        params={params}
        page={view.page}
        pages={view.pages}
        total={view.total}
        noun="accounts"
      />
    </>
  );
}
