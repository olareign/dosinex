import { ADMIN_ROLE_LABELS, ADMIN_ROLES } from "@dosinex/shared";
import Link from "next/link";
import { Avatar } from "@/components/admin/Avatar";
import { Chip } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { InviteAdmin, MemberActions } from "@/components/admin/Team";
import { LocalTime } from "@/components/cms/LocalTime";
import { teamStatus } from "@/lib/admin-dashboard";
import { paginate, teamQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { adminAccounts } from "@/lib/store";

export default async function AdminTeam({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const me = await requireAdmin("team.manage");
  const sp = await searchParams;
  const query = teamQuery(sp);
  const now = new Date();
  const q = query.q?.toLowerCase();
  const found = (await adminAccounts().list()).filter(
    (a) => (!query.role || a.role === query.role) && (!q || `${a.name} ${a.email}`.toLowerCase().includes(q)),
  );
  const view = paginate(found, query.page);

  return (
    <>
      <header className="ad-head ad-head--row">
        <div>
          <h1>Team</h1>
          <p>Who can help you run Dosinex, and what each person can do.</p>
        </div>
        <div className="ad-head-actions">
          <InviteAdmin startOpen={sp.invite === "1"} />
        </div>
      </header>

      <form className="ad-filters" method="get" role="search" aria-label="Filter the team">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input className="sp-input" type="search" name="q" defaultValue={query.q} placeholder="Name or email" />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Role</span>
          <select className="ad-select" name="role" defaultValue={query.role ?? ""}>
            <option value="">Any role</option>
            {ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {ADMIN_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {(query.q || query.role) && (
          <Link href="/admin/team" className="ad-more">
            Clear
          </Link>
        )}
      </form>

      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Two-step</th>
              <th scope="col">Last sign-in</th>
              <th scope="col">
                <span className="sp-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((a) => {
              const status = teamStatus(a, now);
              return (
                <tr key={a.id}>
                  <td data-label="Person">
                    <span className="ad-person">
                      <Avatar name={a.name} />
                      <span>
                        <b>{a.name}</b>
                        <small>{a.email}</small>
                      </span>
                    </span>
                  </td>
                  <td data-label="Role">{ADMIN_ROLE_LABELS[a.role]}</td>
                  <td data-label="Status">
                    <Chip tone={status.tone}>{status.label}</Chip>
                  </td>
                  <td data-label="Two-step">{a.twoStep ? "On" : "Not yet"}</td>
                  <td data-label="Last sign-in">
                    {a.lastSignInAt ? <LocalTime iso={a.lastSignInAt} format="datetime" /> : "Never"}
                  </td>
                  <td className="ad-row-action">
                    {a.id === me.id ? (
                      <span className="ad-muted">This is you</span>
                    ) : (
                      <MemberActions
                        member={{
                          id: a.id,
                          name: a.name,
                          role: a.role,
                          twoStep: a.twoStep,
                          state: a.status === "disabled" ? "off" : a.status === "invited" ? "waiting" : "active",
                        }}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
            {view.rows.length === 0 && (
              <tr>
                <td colSpan={6} className="ad-empty-cell">
                  Nobody matches that.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/team"
        params={{ q: query.q, role: query.role }}
        page={view.page}
        pages={view.pages}
        total={view.total}
        noun={view.total === 1 ? "person" : "people"}
      />
    </>
  );
}
