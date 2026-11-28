import Link from "next/link";
import { AskForm } from "@/components/recruit/AskForm";
import { Avatar } from "@/components/recruit/Avatar";
import { BOARD_STAGES, STAGE_LABEL } from "@/content/assessments";
import { LocalTime } from "@/components/cms/LocalTime";
import { fitOf, homeFor, suggestionsFor } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Home" };

const hello = (d: Date) => {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(d),
  );
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const TAG: Record<string, { label: string; cls: string }> = {
  replied: { label: "Replied", cls: "replied" },
  "follow-up": { label: "Follow-up due", cls: "offer" },
  mark: { label: "To mark", cls: "offer" },
  gone: { label: "Unavailable", cls: "not_a_fit" },
};

/** The recruiter's start, as drawn on the canvas: what needs them today, their roles, and new matches. */
export default async function RecruitHome() {
  const { recruiter, access } = await getRecruitContext();
  const now = new Date();
  const h = await homeFor(recruiter, now);
  const people = h.memberLists.reduce((n, x) => n + x.members.length, 0);
  const first = recruiter.name.split(" ")[0];
  const matches = h.roles.flatMap((role) =>
    suggestionsFor(role.brief, h.people, h.inRole.get(role.id) ?? new Set(), 4).map((m) => ({ role, m })),
  );
  const lastOf = (roleId: string) =>
    h.memberLists
      .find((x) => x.role.id === roleId)
      ?.members.map((m) => m.stageAt)
      .sort()
      .at(-1);
  const rate = h.reply.messaged ? Math.round((h.reply.answered / h.reply.messaged) * 100) : null;
  const rateGood = rate !== null && rate >= 30;

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>
            {hello(now)}, {first}
          </h1>
          <p>
            <LocalTime iso={now.toISOString()} format="date" /> ·{" "}
            {h.todo.length
              ? `${h.todo.length} ${h.todo.length === 1 ? "thing needs" : "things need"} you today`
              : "nothing is waiting on you"}
          </p>
        </div>
        <Link href="/recruit/find" className="sp-btn sp-btn--primary">
          Find talent
        </Link>
      </div>

      <section className="hr-kpis hr-kpis--4" aria-label="At a glance">
        <div className="hr-card hr-kpi">
          <span>People in your roles</span>
          <b>{people}</b>
          <small className="hr-fine">
            across {h.roles.length} open {h.roles.length === 1 ? "role" : "roles"}
          </small>
        </div>
        <div className={`hr-card hr-kpi${h.todo.length ? " hr-kpi--att" : ""}`}>
          <span>Waiting on you</span>
          <b>{h.todo.length}</b>
          <small className="hr-fine">
            <span className={h.todo.length ? "hr-tone-warn" : ""}>
              {h.todo.length ? "Needs attention" : "All clear"}
            </span>
            {h.todo.length > 0 && ` · ${h.replies} ${h.replies === 1 ? "reply" : "replies"}, ${h.followUps} follow-ups`}
          </small>
        </div>
        <div className={`hr-card hr-kpi${rateGood ? " hr-kpi--good" : ""}`}>
          <span>Reply rate</span>
          <b>{rate === null ? "None yet" : `${rate}%`}</b>
          <small className="hr-fine">
            {rate === null ? (
              "Send a message to see it"
            ) : (
              <>
                <span className={rateGood ? "hr-tone-good" : ""}>{rateGood ? "Good" : "Low"}</span> · {h.reply.answered}{" "}
                of {h.reply.messaged} {h.reply.messaged === 1 ? "person" : "people"} messaged
              </>
            )}
          </small>
        </div>
        <div className="hr-card hr-kpi">
          <span>New matches</span>
          <b>{matches.length}</b>
          <small className="hr-fine">fit your open roles</small>
        </div>
      </section>

      <div className="hr-grid2">
        <div style={{ display: "grid", gap: 18, minWidth: 0 }}>
          <section className="hr-card" aria-labelledby="todo-h">
            <div className="hr-card-h">
              <h2 id="todo-h">To do today</h2>
              <span className="hr-fine">Oldest first</span>
            </div>
            {h.todo.length === 0 ? (
              <p className="hr-pad hr-muted">
                You are up to date. Replies, follow-ups and answers to mark appear here.
              </p>
            ) : (
              <ul className="hr-todo">
                {h.todo.slice(0, 8).map((t) => (
                  <li key={t.key}>
                    <Avatar
                      name={t.name.replace(/^Follow up with |^Interview | replied$/g, "")}
                      tone={t.tag}
                      {...(t.tag === "mark" ? { glyph: "✎" } : {})}
                    />
                    <span style={{ minWidth: 0 }}>
                      <b>{t.name}</b>
                      <small>{t.text}</small>
                    </span>
                    <span className={`hr-st hr-st--${TAG[t.tag]!.cls} hr-hide-sm`}>{TAG[t.tag]!.label}</span>
                    <Link href={t.href} className="sp-btn sp-btn--ghost hr-sm">
                      {t.action}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="hr-card" aria-labelledby="roles-h">
            <div className="hr-card-h">
              <h2 id="roles-h">Your roles</h2>
              <Link href="/recruit/roles" className="hr-link">
                View all
              </Link>
            </div>
            {h.roles.length === 0 ? (
              <p className="hr-pad hr-muted">
                No roles yet. <Link href="/recruit/roles">Open your first role</Link>, then add people to it from
                search.
              </p>
            ) : (
              <>
                <div style={{ overflowX: "auto" }}>
                  <table className="hr-table">
                    <thead>
                      <tr>
                        <th>Role</th>
                        <th className="hr-hide-sm">Pipeline</th>
                        <th>New matches</th>
                        <th className="hr-hide-sm">Last activity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {h.roles.map((r) => {
                        const n = matches.filter((x) => x.role.id === r.id).length;
                        const last = lastOf(r.id);
                        return (
                          <tr key={r.id}>
                            <td>
                              <Link href={`/recruit/roles/${r.id}`} className="hr-strong">
                                {r.title}
                              </Link>
                              <div className="hr-fine">
                                {r.place ? `${r.place} · ` : ""}opened <LocalTime iso={r.createdAt} format="date" />
                              </div>
                            </td>
                            <td className="hr-hide-sm">
                              <div
                                className="hr-funnel"
                                role="img"
                                aria-label={`${r.members} people: ${BOARD_STAGES.map((s) => `${r.counts[s] ?? 0} ${STAGE_LABEL[s].toLowerCase()}`).join(", ")}`}
                              >
                                {BOARD_STAGES.map((s) =>
                                  r.counts[s] ? (
                                    <i key={s} className={`hr-f-${s}`} style={{ flex: r.counts[s] }} />
                                  ) : null,
                                )}
                              </div>
                              <div className="hr-fine" style={{ marginTop: 4 }}>
                                {BOARD_STAGES.filter((s) => r.counts[s])
                                  .map((s) => `${r.counts[s]} ${STAGE_LABEL[s].toLowerCase()}`)
                                  .join(" · ") || "Nobody yet"}
                              </div>
                            </td>
                            <td>
                              {n ? <span className="hr-new">{n} new</span> : <span className="hr-muted">None</span>}
                            </td>
                            <td className="hr-hide-sm hr-muted">
                              {last ? <LocalTime iso={last} format="date" /> : "No activity"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="hr-legend" aria-hidden="true">
                  {BOARD_STAGES.map((s) => (
                    <span key={s}>
                      <i className={`hr-f-${s}`} />
                      {STAGE_LABEL[s]}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        <aside style={{ display: "grid", gap: 18, alignContent: "start" }} aria-label="New matches">
          <section className="hr-card">
            <div className="hr-card-h">
              <h2>New matches</h2>
              {matches.length > 4 && (
                <Link href="/recruit/find" className="hr-link">
                  See all {matches.length}
                </Link>
              )}
            </div>
            {matches.length === 0 ? (
              <p className="hr-pad hr-muted">
                Add a brief to a role and people who match it, and are not in it yet, appear here.
              </p>
            ) : (
              <ul className="hr-todo hr-todo--tight">
                {matches.slice(0, 4).map(({ role, m }) => {
                  const fit = fitOf(role.brief, m.candidate);
                  return (
                    <li key={`${role.id}-${m.candidate.slug}`}>
                      <Avatar name={m.candidate.name} />
                      <span style={{ minWidth: 0 }}>
                        <b>{m.candidate.name}</b>
                        <small>
                          {role.title}
                          {fit ? ` · ${fit.met} of ${fit.total} asked for` : ""}
                        </small>
                      </span>
                      <Link
                        href={`/recruit/find?q=${encodeURIComponent(role.brief)}&p=${m.candidate.slug}&role=${role.id}`}
                        className="sp-btn sp-btn--ghost hr-sm"
                      >
                        Review
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="hr-card hr-pad" aria-labelledby="ask-h">
            <h2 id="ask-h" style={{ margin: 0, fontSize: "1rem" }}>
              Describe who you need
            </h2>
            <span className="hr-fine">
              Type it the way you would brief a colleague. The assistant turns it into skills, place and years you can
              adjust.
            </span>
            <AskForm initial="" disabled={!access.active} />
          </section>
        </aside>
      </div>
    </main>
  );
}
