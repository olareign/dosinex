import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/cms/LocalTime";
import { MoveMenu, NewAssessment, RoleForm } from "@/components/hiring/RoleControls";
import { BOARD_STAGES, STAGE_LABEL } from "@/content/assessments";
import { peopleFor } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Role" };

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export default async function RolePage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab } = await searchParams;
  const { email, recruiter, access } = await getRecruitContext();
  const role = /^[0-9a-f-]{36}$/.test(id) ? await hiring().getRole(email, id) : null;
  if (!role) notFound();
  const [members, people, assessments] = await Promise.all([
    hiring().members(email, role.id),
    peopleFor(recruiter.isDemo),
    hiring().listAssessments(email, role.id),
  ]);
  const view = tab === "assessments" ? "assessments" : tab === "list" ? "list" : "pipeline";
  const name = (slug: string) => people.get(slug)?.name ?? slug;
  const done = members.filter((m) => m.stage === "hired" || m.stage === "not_a_fit");

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href="/recruit/roles">Roles</Link> / {role.title}
          </div>
          <h1>
            {role.title}
            {role.place ? `, ${role.place}` : ""}
          </h1>
          <p>
            {members.length} {members.length === 1 ? "person" : "people"}
            {role.brief ? ` · ${role.brief}` : ""}
          </p>
        </div>
        <div className="hr-actions">
          <Link
            href={`/recruit/find${role.brief ? `?q=${encodeURIComponent(role.brief)}` : ""}`}
            className="sp-btn sp-btn--primary"
          >
            Find people for this role
          </Link>
        </div>
      </div>
      <nav className="hr-tabs" aria-label="Role">
        <Link href={`/recruit/roles/${role.id}`} aria-current={view === "pipeline" ? "page" : undefined}>
          Pipeline
        </Link>
        <Link href={`/recruit/roles/${role.id}?tab=list`} aria-current={view === "list" ? "page" : undefined}>
          List
        </Link>
        <Link
          href={`/recruit/roles/${role.id}?tab=assessments`}
          aria-current={view === "assessments" ? "page" : undefined}
        >
          Assessments {assessments.length > 0 ? `(${assessments.length})` : ""}
        </Link>
      </nav>

      {view === "pipeline" && (
        <>
          {members.length === 0 && (
            <p className="rc-empty">
              Nobody in this role yet. <Link href="/recruit/find">Search</Link> and press “Add to {role.title}” on
              anyone who fits.
            </p>
          )}
          <div className="hr-board" role="list" aria-label="Pipeline stages">
            {BOARD_STAGES.map((stage) => {
              const here = members.filter((m) => m.stage === stage);
              return (
                <section key={stage} role="listitem" aria-label={`${STAGE_LABEL[stage]}, ${here.length}`}>
                  <div className="hr-col-h">
                    <span className={`hr-st hr-st--${stage}`}>{STAGE_LABEL[stage]}</span>
                    <b>{here.length}</b>
                  </div>
                  <div className="hr-cards">
                    {here.map((m) => {
                      const p = people.get(m.slug);
                      return (
                        <article key={m.slug} className="hr-pc">
                          <div className="hr-who">
                            <span className="hr-av">{initials(name(m.slug))}</span>
                            <div style={{ minWidth: 0 }}>
                              {p ? <Link href={`/recruit/candidates/${m.slug}`}>{p.name}</Link> : <b>{m.slug}</b>}
                              <small>{p ? p.headline : "No longer available in search"}</small>
                            </div>
                          </div>
                          <small>
                            In {STAGE_LABEL[stage].toLowerCase()} since <LocalTime iso={m.stageAt} format="date" />
                          </small>
                          <MoveMenu roleId={role.id} slug={m.slug} name={name(m.slug)} stage={m.stage} />
                        </article>
                      );
                    })}
                    {here.length === 0 && <div className="hr-empty-col">Nobody here yet.</div>}
                  </div>
                </section>
              );
            })}
          </div>
          {done.length > 0 && <p className="hr-fine">{done.length} hired or not a fit. They are in the List tab.</p>}
        </>
      )}

      {view === "list" && (
        <section className="hr-card">
          <div style={{ overflowX: "auto" }}>
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Person</th>
                  <th>Stage</th>
                  <th className="hr-hide-sm">Since</th>
                  <th>Move</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.slug}>
                    <td>
                      <b>{name(m.slug)}</b>
                      <div className="hr-fine">{people.get(m.slug)?.headline ?? "No longer available in search"}</div>
                    </td>
                    <td>
                      <span className={`hr-st hr-st--${m.stage}`}>{STAGE_LABEL[m.stage]}</span>
                    </td>
                    <td className="hr-hide-sm hr-muted">
                      <LocalTime iso={m.stageAt} format="date" />
                    </td>
                    <td style={{ minWidth: 220 }}>
                      <MoveMenu roleId={role.id} slug={m.slug} name={name(m.slug)} stage={m.stage} />
                    </td>
                  </tr>
                ))}
                {members.length === 0 && (
                  <tr>
                    <td colSpan={4} className="hr-muted">
                      Nobody in this role yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {view === "assessments" && (
        <div className="hr-grid2">
          <section className="hr-card" aria-label="Assessments">
            <div className="hr-card-h">
              <h2>Assessments</h2>
            </div>
            {assessments.length === 0 ? (
              <p className="hr-pad hr-muted">
                No assessments for this role yet. Create one on the right: the assistant can draft it from your brief.
              </p>
            ) : (
              <table className="hr-table">
                <tbody>
                  {assessments.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Link href={`/recruit/assessments/${a.id}`} className="hr-strong">
                          {a.title}
                        </Link>
                        <div className="hr-fine">
                          {a.timeLimitMin} minutes ·{" "}
                          {a.closesAt ? (
                            <>
                              closes <LocalTime iso={a.closesAt} format="datetime" />
                            </>
                          ) : (
                            "not sent yet"
                          )}
                        </div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {a.closesAt ? (
                          <Link href={`/recruit/assessments/${a.id}/results`} className="sp-btn sp-btn--ghost">
                            Results
                          </Link>
                        ) : (
                          <Link href={`/recruit/assessments/${a.id}`} className="sp-btn sp-btn--ghost">
                            Edit
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <aside style={{ display: "grid", gap: 16 }}>
            {access.active && (
              <section className="hr-card">
                <div className="hr-card-h">
                  <h2>New assessment</h2>
                </div>
                <NewAssessment roleId={role.id} />
              </section>
            )}
            <details className="hr-card">
              <summary className="hr-card-h" style={{ cursor: "pointer" }}>
                <h2>Edit role and brief</h2>
              </summary>
              <RoleForm role={role} />
            </details>
          </aside>
        </div>
      )}
    </main>
  );
}
