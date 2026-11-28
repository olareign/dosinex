import Link from "next/link";
import { RoleForm } from "@/components/hiring/RoleControls";
import { BOARD_STAGES, STAGE_LABEL } from "@/content/assessments";
import { LocalTime } from "@/components/cms/LocalTime";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Roles" };

/** Every role the recruiter is hiring for, with where its people are, and a form to open a new one. */
export default async function RolesPage() {
  const { email, access } = await getRecruitContext();
  const roles = await hiring().listRoles(email);
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Roles</h1>
          <p>
            One role per position you are hiring for. Add people to it, move them through the stages, and send
            assessments.
          </p>
        </div>
      </div>
      {roles.length === 0 ? (
        <p className="rc-empty">No roles yet. Open your first one below, then add people to it from search.</p>
      ) : (
        <section className="hr-card" aria-label="Your roles">
          <div style={{ overflowX: "auto" }}>
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th className="hr-hide-sm">Pipeline</th>
                  <th>People</th>
                  <th className="hr-hide-sm">Opened</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/recruit/roles/${r.id}`} className="hr-strong">
                        {r.title}
                      </Link>
                      {r.place && <div className="hr-fine">{r.place}</div>}
                    </td>
                    <td className="hr-hide-sm">
                      <div
                        className="hr-funnel"
                        role="img"
                        aria-label={BOARD_STAGES.map((s) => `${r.counts[s] ?? 0} ${STAGE_LABEL[s]}`).join(", ")}
                      >
                        {BOARD_STAGES.map((s) =>
                          r.counts[s] ? <i key={s} className={`hr-f-${s}`} style={{ flex: r.counts[s] }} /> : null,
                        )}
                      </div>
                      <div className="hr-fine" style={{ marginTop: 4 }}>
                        {BOARD_STAGES.filter((s) => r.counts[s])
                          .map((s) => `${r.counts[s]} ${STAGE_LABEL[s].toLowerCase()}`)
                          .join(" · ") || "Nobody yet"}
                      </div>
                    </td>
                    <td>{r.members}</td>
                    <td className="hr-hide-sm hr-muted">
                      <LocalTime iso={r.createdAt} format="date" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {access.active ? (
        <section className="hr-card" aria-labelledby="new-role">
          <div className="hr-card-h">
            <h2 id="new-role">Open a role</h2>
          </div>
          <RoleForm />
        </section>
      ) : (
        <p className="rc-empty">
          Your free trial has ended. <Link href="/recruit/billing">Choose a plan</Link> to open roles. Your roles and
          notes are kept.
        </p>
      )}
    </main>
  );
}
