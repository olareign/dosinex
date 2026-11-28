import Link from "next/link";
import { AddToRoleMenu } from "@/components/recruit/AddToRoleMenu";
import { AskForm } from "@/components/recruit/AskForm";
import { Avatar } from "@/components/recruit/Avatar";
import { MemberNote } from "@/components/recruit/MemberNote";
import { MessagePanel } from "@/components/recruit/MessagePanel";
import { ResultControls } from "@/components/recruit/ResultControls";
import { SummaryPanel } from "@/components/recruit/SummaryPanel";
import { TalentList, type Row } from "@/components/recruit/TalentList";
import { STAGE_LABEL, type Stage } from "@/content/assessments";
import {
  filtersFromParams,
  filtersToParams,
  isEmptySearch,
  parsePlainQuery,
  searchCandidates,
  type Match,
} from "@/content/discovery";
import { Slug } from "@/content/schemas";
import { discoverableCandidate, discoverableCandidates } from "@/lib/discovery";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Find talent" };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const TABS = ["overview", "projects", "experience", "certificates", "notes"] as const;
type Tab = (typeof TABS)[number];

const stageClass = (s?: Stage) => (s ? s : "saved");

export default async function FindTalent({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const { email, recruiter, access } = await getRecruitContext();
  const q = one(params.q);
  const fromParams = filtersFromParams(params);
  // A plain request in the address (from Home or a role) is read the same way the search box reads it.
  const filters = isEmptySearch(fromParams) && q ? parsePlainQuery(q) : fromParams;
  const sort = one(params.sort);
  const show = one(params.show);
  // Only a well-formed page address is ever looked up.
  const selectedParam = Slug.safeParse(one(params.p)).success ? one(params.p) : "";
  const tab: Tab = (TABS as readonly string[]).includes(one(params.tab)) ? (one(params.tab) as Tab) : "overview";
  const compose = one(params.compose) === "1";
  const preferred = one(params.role);

  const [pool, roleList] = access.active
    ? await Promise.all([discoverableCandidates(recruiter.isDemo), hiring().listRoles(email)])
    : [[], []];
  const open = roleList.filter((r) => !r.closedAt);
  const roles = open.map((r) => ({ id: r.id, title: r.title, people: r.members }));
  const membership = new Map<string, { roleId: string; title: string; stage: Stage; note: string }[]>();
  for (const [r, members] of await Promise.all(
    open.map(async (r) => [r, await hiring().members(email, r.id)] as const),
  ))
    for (const m of members)
      membership.set(m.slug, [
        ...(membership.get(m.slug) ?? []),
        { roleId: r.id, title: r.title, stage: m.stage, note: m.note },
      ]);

  let matches: Match[] = searchCandidates(pool, filters);
  if (show === "free") matches = matches.filter((m) => !membership.has(m.candidate.slug));
  if (sort === "years")
    matches = [...matches].sort((a, b) => b.candidate.yearsExperience - a.candidate.yearsExperience);
  if (sort === "name") matches = [...matches].sort((a, b) => a.candidate.name.localeCompare(b.candidate.name));
  const view = paginate(matches, Math.max(1, Number.parseInt(one(params.page), 10) || 1), 20);
  const shown = view.items;

  // The person in the panel: the one asked for, else the first result. Someone outside the results still opens.
  const wanted = selectedParam || shown[0]?.candidate.slug || "";
  const match = matches.find((m) => m.candidate.slug === wanted);
  const c =
    match?.candidate ?? (wanted && access.active ? await discoverableCandidate(wanted, recruiter.isDemo) : null);
  const inRoles = c ? (membership.get(c.slug) ?? []) : [];

  const base = new URLSearchParams(filtersToParams(filters).toString());
  if (q) base.set("q", q);
  if (sort) base.set("sort", sort);
  if (show) base.set("show", show);
  if (preferred) base.set("role", preferred);
  if (view.page > 1) base.set("page", String(view.page));
  const link = (over: Record<string, string>, drop: string[] = []) => {
    const p = new URLSearchParams(base.toString());
    for (const k of drop) p.delete(k);
    for (const [k, v] of Object.entries(over)) p.set(k, v);
    return `/recruit/find?${p.toString()}`;
  };
  const rows: Row[] = shown.map((m) => {
    const asked = m.facts.length + m.evidence.length + m.missing.length;
    const rs = membership.get(m.candidate.slug) ?? [];
    return {
      slug: m.candidate.slug,
      name: m.candidate.name,
      headline: m.candidate.headline,
      meta: [m.candidate.location, m.candidate.yearsExperience ? `${m.candidate.yearsExperience} yrs` : ""]
        .filter(Boolean)
        .join(" · "),
      met: asked - m.missing.length,
      asked,
      stage: rs[0] ? STAGE_LABEL[rs[0].stage] : "Not in a role",
      stageClass: rs[0] ? stageClass(rs[0].stage) : "saved",
      href: link({ p: m.candidate.slug }, ["tab", "compose"]),
    };
  });

  // "We understood": each part of the search as a chip with a link that drops it.
  const chips: { label: string; href: string }[] = [
    ...filters.keywords.map((k) => ({
      label: k,
      href: link({}, ["q", "p", "page"]).replace(
        /([?&])k=[^&]*/,
        "$1k=" + encodeURIComponent(filters.keywords.filter((x) => x !== k).join(",")),
      ),
    })),
    ...(filters.location ? [{ label: filters.location, href: link({}, ["q", "place", "p", "page"]) }] : []),
    ...(filters.minYears !== null
      ? [{ label: `${filters.minYears}+ years`, href: link({}, ["q", "years", "p", "page"]) }]
      : []),
    ...(filters.openOnly ? [{ label: "Open to work", href: link({}, ["q", "open", "p", "page"]) }] : []),
  ];
  const role = open.find((r) => r.id === preferred);
  const tabHref = (t: Tab) => link({ p: wanted, tab: t }, ["compose"]);
  const first = c?.name.split(" ")[0] ?? "";

  return (
    <main className="rc-page hr tl">
      <div className={`tl-top${selectedParam ? " tl-top--sheet" : ""}`}>
        <div className="hr-head">
          <div>
            <h1>Find talent</h1>
            <p>Only people who chose to be found. Every match shows where the proof is.</p>
          </div>
        </div>
        <section className="hr-card tl-brief" aria-label="Brief">
          <AskForm initial={q} disabled={!access.active} />
          {chips.length > 0 && (
            <div className="tl-understood">
              <span>We understood</span>
              {chips.map((ch) => (
                <span key={ch.label} className="tl-chip">
                  {ch.label}
                  <Link href={ch.href} aria-label={`Remove ${ch.label}`}>
                    ×
                  </Link>
                </span>
              ))}
              <details className="tl-addfilter">
                <summary>+ Add filter</summary>
                <form method="get" action="/recruit/find" className="tl-filterform" aria-label="Filters">
                  {sort && <input type="hidden" name="sort" value={sort} />}
                  {show && <input type="hidden" name="show" value={show} />}
                  {preferred && <input type="hidden" name="role" value={preferred} />}
                  <label>
                    Skills or keywords
                    <input
                      className="sp-input"
                      name="k"
                      defaultValue={filters.keywords.join(", ")}
                      placeholder="e.g. Node.js, PostgreSQL"
                    />
                  </label>
                  <label>
                    Place
                    <input className="sp-input" name="place" defaultValue={filters.location} placeholder="e.g. Lagos" />
                  </label>
                  <label>
                    Min. years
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
                  <label className="tl-check">
                    <input type="checkbox" name="open" value="1" defaultChecked={filters.openOnly} /> Open to work only
                  </label>
                  <button type="submit" className="sp-btn sp-btn--primary">
                    Apply
                  </button>
                </form>
              </details>
            </div>
          )}
        </section>
        {access.active && (
          <div className="tl-toolbar">
            <b>
              {matches.length} {matches.length === 1 ? "person" : "people"}
            </b>
            <span className="hr-muted">
              {role ? `for ${role.title}` : isEmptySearch(filters) ? "you can find" : "match your brief"}
            </span>
            <span style={{ flex: 1 }} />
            <ResultControls />
          </div>
        )}
      </div>

      {!access.active ? (
        <section className="hr-card tl-state">
          <b>Your free trial has ended</b>
          <p>Your roles, people and notes are kept. Choose a plan to search and message again.</p>
          <Link href="/recruit/billing" className="sp-btn sp-btn--primary">
            Choose a plan · ₦20,000 a month
          </Link>
        </section>
      ) : matches.length === 0 ? (
        <section className="hr-card tl-state" aria-live="polite">
          <b>{pool.length === 0 ? "No professionals have chosen to be found yet" : "Nobody matches all of that"}</b>
          <p>
            {pool.length === 0
              ? "Check back soon."
              : "Try fewer keywords, or remove the place or years. Your brief is kept."}
          </p>
          {!isEmptySearch(filters) && (
            <Link href="/recruit/find" className="sp-btn sp-btn--ghost">
              Clear the search
            </Link>
          )}
        </section>
      ) : (
        <div className={`tl-split${selectedParam ? " tl-split--sheet" : ""}`}>
          <div className="tl-listwrap">
            <TalentList rows={rows} selected={wanted} roles={roles} preferred={preferred} />
            {view.pages > 1 && (
              <nav className="rc-pager" aria-label="Pages">
                {view.page > 1 && (
                  <Link href={link({ page: String(view.page - 1) }, ["p", "tab", "compose"])}>Previous</Link>
                )}
                <span>
                  {view.from}–{view.to} of {view.total}
                </span>
                {view.page < view.pages && (
                  <Link href={link({ page: String(view.page + 1) }, ["p", "tab", "compose"])}>Next</Link>
                )}
              </nav>
            )}
          </div>
          {c && (
            <section className="hr-card tl-panel" aria-label={`${c.name}, profile`}>
              <div className="tl-ph">
                <Link href={link({}, ["p", "tab", "compose"])} className="tl-back">
                  ← {matches.length} people
                </Link>
                <div className="tl-id">
                  <Avatar name={c.name} size={56} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h2>{c.name}</h2>
                    <p>{c.headline}</p>
                  </div>
                  {c.availability && <span className="hr-st hr-st--replied">{c.availability}</span>}
                </div>
                <div className="tl-facts">
                  {c.location && <span>{c.location}</span>}
                  {c.yearsExperience > 0 && <span>{c.yearsExperience} years</span>}
                </div>
                <div className="tl-acts">
                  <AddToRoleMenu slug={c.slug} name={c.name} roles={roles} inRoles={inRoles} preferred={preferred} />
                  <Link href={link({ p: c.slug, compose: "1" }, ["tab"]) + "#message"} className="sp-btn sp-btn--ghost">
                    Draft message
                  </Link>
                  <Link href={`/recruit/candidates/${c.slug}`} className="sp-btn sp-btn--ghost tl-full">
                    Open full page ↗
                  </Link>
                </div>
              </div>
              <nav className="tl-tabs" aria-label="Profile">
                {(
                  [
                    ["overview", "Overview"],
                    ["projects", `Projects ${c.projects.length}`],
                    ["experience", `Experience ${c.experiences.length}`],
                    ["certificates", `Certificates ${c.certifications.length + c.education.length}`],
                    ["notes", "Your notes"],
                  ] as const
                ).map(([t, label]) => (
                  <Link key={t} href={tabHref(t)} aria-current={tab === t && !compose ? "page" : undefined}>
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="tl-pb">
                {compose && (
                  <div id="message">
                    <MessagePanel
                      slug={c.slug}
                      firstName={first}
                      sender={`${recruiter.name}, ${recruiter.company}`}
                      roles={inRoles.map((r) => ({ id: r.roleId, title: r.title, stage: r.stage }))}
                    />
                  </div>
                )}
                {tab === "overview" && !compose && (
                  <>
                    {match && match.facts.length + match.evidence.length + match.missing.length > 0 && (
                      <div className="tl-sec">
                        <h3>
                          How they match your brief · {match.facts.length + match.evidence.length} of{" "}
                          {match.facts.length + match.evidence.length + match.missing.length}
                        </h3>
                        <ul className="tl-ev">
                          {match.facts.map((f) => (
                            <li key={f}>
                              <i className="ok" aria-hidden="true">
                                ✓
                              </i>
                              <span>{f}</span>
                            </li>
                          ))}
                          {match.evidence.map((e) => (
                            <li key={e.keyword}>
                              <i className="ok" aria-hidden="true">
                                ✓
                              </i>
                              <span>
                                <b>{e.keyword}</b> {e.where}
                              </span>
                              <Link href={`/recruit/candidates/${c.slug}`}>See proof</Link>
                            </li>
                          ))}
                          {match.missing.map((k) => (
                            <li key={k} className="miss">
                              <i aria-hidden="true">–</i>
                              <span>
                                <b>{k}</b> not shown on the page. Ask them.
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <SummaryPanel slug={c.slug} search={base.toString()} searched={!isEmptySearch(filters)} />
                    {c.summary && (
                      <div className="tl-sec">
                        <h3>About</h3>
                        <p className="rc-pre">{c.summary}</p>
                      </div>
                    )}
                    {c.competencies.length > 0 && (
                      <div className="tl-sec">
                        <h3>Key skills</h3>
                        <ul className="tl-chips">
                          {c.competencies.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {c.projects.length > 0 && (
                      <div className="tl-sec">
                        <h3>Projects</h3>
                        <div className="tl-proj">
                          {c.projects.slice(0, 2).map((p) => (
                            <div key={p.id}>
                              <b>{p.title}</b>
                              <small>
                                {p.role} · {p.years}
                              </small>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {c.experiences.length > 0 && (
                      <div className="tl-sec">
                        <h3>Experience</h3>
                        <div className="tl-xp">
                          {c.experiences.slice(0, 3).map((e, i) => (
                            <div key={`${e.company}-${i}`}>
                              <span>
                                <b>{e.role}</b> · {e.company}
                              </span>
                              <small>{e.years}</small>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
                {tab === "projects" && !compose && (
                  <div className="tl-sec">
                    {c.projects.length === 0 && <p className="hr-muted">No projects on the page.</p>}
                    <ul className="rc-items">
                      {c.projects.map((p) => (
                        <li key={p.id}>
                          <b>{p.title}</b>
                          <span className="rc-dim">
                            {p.role} · {p.location} · {p.years} · {p.status === "ongoing" ? "Ongoing" : "Completed"}
                          </span>
                          {p.scope && <p className="rc-pre">{p.scope}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {tab === "experience" && !compose && (
                  <div className="tl-sec">
                    {c.experiences.length === 0 && <p className="hr-muted">No experience on the page.</p>}
                    <ul className="rc-items">
                      {c.experiences.map((e, i) => (
                        <li key={`${e.company}-${i}`}>
                          <b>
                            {e.role}, {e.company}
                          </b>
                          <span className="rc-dim">{e.years}</span>
                          {e.notes && <p className="rc-pre">{e.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {tab === "certificates" && !compose && (
                  <div className="tl-sec">
                    {c.certifications.length + c.education.length === 0 && (
                      <p className="hr-muted">No certificates or education on the page.</p>
                    )}
                    <ul className="rc-items">
                      {c.certifications.map((x, i) => (
                        <li key={`c${i}`}>
                          <b>{x.title}</b>
                          <span className="rc-dim">
                            {x.issuer} · {x.year}
                          </span>
                        </li>
                      ))}
                      {c.education.map((e, i) => (
                        <li key={`e${i}`}>
                          <b>{e.qualification}</b>
                          <span className="rc-dim">
                            {e.institution} · {e.years}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {tab === "notes" && !compose && (
                  <div className="tl-sec">
                    {inRoles.length === 0 ? (
                      <p className="hr-muted">Add {first} to a role and keep a private note here. Only you see it.</p>
                    ) : (
                      inRoles.map((r) => (
                        <MemberNote key={r.roleId} roleId={r.roleId} slug={c.slug} role={r.title} initial={r.note} />
                      ))
                    )}
                  </div>
                )}
                <p className="tl-priv">
                  {first}&apos;s phone and email are never shown. Your message reaches them through Dosinex, and they
                  reply to your email if interested. Facts here are written by {first} and not checked by Dosinex.
                </p>
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
