import { Briefcase } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/cms/LocalTime";
import { Board, type Card } from "@/components/hiring/Board";
import { MoveMenu, NewAssessment, RoleForm } from "@/components/hiring/RoleControls";
import { RoleTools } from "@/components/hiring/RoleTools";
import { MemberNote } from "@/components/recruit/MemberNote";
import { STAGE_LABEL, type Stage } from "@/content/assessments";
import { FOLLOW_UP_DAYS, fitOf, peopleFor, suggestionsFor } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Role" };

const ago = (iso: string, now: Date) => {
  const d = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "Today" : d === 1 ? "1d" : `${d}d`;
};

/** What the recruiter should do next with this person, in a few words. */
function nextStep(stage: Stage, first: string, iso: string, now: Date): { text: string; attention: boolean } {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (stage === "saved") return { text: days <= 0 ? "Added today" : "Ready to contact", attention: false };
  if (stage === "contacted")
    return days >= FOLLOW_UP_DAYS
      ? { text: "Follow-up due", attention: true }
      : { text: "Waiting for a reply", attention: false };
  if (stage === "replied") return { text: `Reply to ${first}`, attention: true };
  if (stage === "interviewing") return { text: "In interviews", attention: false };
  return { text: "Offer made, waiting", attention: false };
}

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; s?: string; sort?: string }>;
};

export default async function RolePage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab, s: query = "", sort = "" } = await searchParams;
  const { email, recruiter, access } = await getRecruitContext();
  const role = /^[0-9a-f-]{36}$/.test(id) ? await hiring().getRole(email, id) : null;
  if (!role) notFound();
  const [members, people, assessments] = await Promise.all([
    hiring().members(email, role.id),
    peopleFor(recruiter.isDemo),
    hiring().listAssessments(email, role.id),
  ]);
  const view =
    tab === "assessments"
      ? "assessments"
      : tab === "list"
        ? "list"
        : tab === "notes"
          ? "notes"
          : tab === "brief"
            ? "brief"
            : "pipeline";
  const now = new Date();
  const memberSet = new Set(members.map((m) => m.slug));
  const fresh = suggestionsFor(role.brief, people, memberSet, 50);
  const name = (slug: string) => people.get(slug)?.name ?? slug;
  const done = members.filter((m) => m.stage === "hired" || m.stage === "not_a_fit");
  const needle = query.trim().toLowerCase();
  const cards: Card[] = members
    .filter((m) => m.stage !== "hired" && m.stage !== "not_a_fit")
    .filter((m) => {
      if (!needle) return true;
      const p = people.get(m.slug);
      return `${p?.name ?? m.slug} ${p?.headline ?? ""} ${p?.competencies.join(" ") ?? ""}`
        .toLowerCase()
        .includes(needle);
    })
    .map((m) => {
      const p = people.get(m.slug);
      const fit = p ? fitOf(role.brief, p) : null;
      const step = p
        ? nextStep(m.stage, p.name.split(" ")[0] ?? p.name, m.stageAt, now)
        : { text: "No longer available in search", attention: false };
      return {
        slug: m.slug,
        name: name(m.slug),
        headline: p ? p.headline : "",
        available: Boolean(p),
        next: step.text,
        attention: step.attention,
        fit: fit ? `${fit.met} of ${fit.total}` : "",
        when: ago(m.stageAt, now),
        stage: m.stage,
      };
    })
    .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : 0));
  if (sort === "recent") cards.reverse();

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
          <Link href={`/recruit/roles/${role.id}?tab=brief`} className="sp-btn sp-btn--ghost">
            Edit brief
          </Link>
          <Link
            href={`/recruit/find${role.brief ? `?q=${encodeURIComponent(role.brief)}&role=${role.id}` : `?role=${role.id}`}`}
            className="sp-btn sp-btn--primary"
          >
            Find more talent{fresh.length ? ` · ${fresh.length} new` : ""}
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
        <Link href={`/recruit/roles/${role.id}?tab=notes`} aria-current={view === "notes" ? "page" : undefined}>
          Notes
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
          {members.length === 0 ? (
            <section className="hr-card tl-empty-role">
              <Briefcase size={40} strokeWidth={1.5} aria-hidden="true" />
              <b>No one in this role yet</b>
              <p>
                Find people who match the brief and add them here.
                {fresh.length > 0 ? ` ${fresh.length} already match.` : ""}
              </p>
              <Link
                href={`/recruit/find${role.brief ? `?q=${encodeURIComponent(role.brief)}&role=${role.id}` : `?role=${role.id}`}`}
                className="sp-btn sp-btn--primary"
              >
                Find talent
              </Link>
            </section>
          ) : (
            <>
              <RoleTools />
              {cards.length === 0 && needle ? (
                <p className="hr-muted">Nobody in this role matches “{query}”.</p>
              ) : (
                <Board key={cards.map((c) => `${c.slug}:${c.stage}`).join()} roleId={role.id} cards={cards} />
              )}
            </>
          )}
          {done.length > 0 && (
            <p className="hr-fine">
              Hired and Not a fit leave the board and stay in the List tab with the date and your note. {done.length}{" "}
              there now.
            </p>
          )}
        </>
      )}

      {view === "notes" && (
        <section className="hr-card hr-pad" aria-label="Notes">
          <p className="hr-fine">Private to you. Nobody else, and never the person, sees these.</p>
          {members.length === 0 && <p className="hr-muted">Add people to this role to keep notes on them.</p>}
          {members.map((m) => (
            <MemberNote key={m.slug} roleId={role.id} slug={m.slug} role={name(m.slug)} initial={m.note} />
          ))}
        </section>
      )}

      {view === "brief" && (
        <section className="hr-card" aria-label="Edit brief">
          <div className="hr-card-h">
            <h2>Edit role and brief</h2>
          </div>
          <RoleForm role={role} />
        </section>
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
