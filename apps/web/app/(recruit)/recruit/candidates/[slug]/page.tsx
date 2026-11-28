import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/cms/LocalTime";
import { AddToRoleMenu } from "@/components/recruit/AddToRoleMenu";
import { Avatar } from "@/components/recruit/Avatar";
import { MemberNote } from "@/components/recruit/MemberNote";
import { MessagePanel } from "@/components/recruit/MessagePanel";
import { SummaryPanel } from "@/components/recruit/SummaryPanel";
import { STAGE_LABEL } from "@/content/assessments";
import { filtersFromParams, filtersToParams, isEmptySearch, searchCandidates } from "@/content/discovery";
import { Slug } from "@/content/schemas";
import { discoverableCandidate } from "@/lib/discovery";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring, leads } from "@/lib/store";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// A neutral title: the name is only shown once access has been checked, inside the page.
export const metadata = { title: "Candidate" };

/** The full profile: the side panel made wide, as one surface with one action bar. */
export default async function CandidatePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { email, recruiter, access } = await getRecruitContext();
  const parsed = Slug.safeParse(slug);
  // Not opted in, unpublished, suspended, or (for a demo recruiter) not a demo page: the same 404 for all of them.
  const c = parsed.success && access.active ? await discoverableCandidate(parsed.data, recruiter.isDemo) : null;
  if (!c) notFound();
  const filters = filtersFromParams(await searchParams);
  const search = filtersToParams(filters).toString();
  const match = isEmptySearch(filters) ? null : (searchCandidates([c], filters)[0] ?? null);
  const [roleList, inRoles, sent] = await Promise.all([
    hiring().listRoles(email),
    hiring().rolesFor(email, c.slug),
    leads().bySender(email, 200),
  ]);
  const open = roleList.filter((r) => !r.closedAt);
  const roles = open.map((r) => ({ id: r.id, title: r.title, people: r.members }));
  const notes = await Promise.all(
    inRoles.map(async (r) => ({
      ...r,
      note: (await hiring().members(email, r.roleId)).find((m) => m.slug === c.slug)?.note ?? "",
    })),
  );
  const messages = sent.filter((m) => m.slug === c.slug);
  const first = c.name.split(" ")[0] ?? c.name;
  const asked = match ? match.facts.length + match.evidence.length + match.missing.length : 0;

  return (
    <main className="rc-page hr">
      <Link href={`/recruit/find${search ? `?${search}` : ""}`} className="hr-link">
        ← Back to results
      </Link>
      <section className="hr-card pf" aria-label={`${c.name}, profile`}>
        <header className="pf-head">
          <Avatar name={c.name} size={60} />
          <div className="pf-id">
            <div className="hr-row" style={{ gap: 10 }}>
              <h1>{c.name}</h1>
              {c.availability && <span className="hr-st tone-info">{c.availability}</span>}
            </div>
            <p>
              {[c.headline, c.location, c.yearsExperience ? `${c.yearsExperience} years` : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="pf-acts">
            <AddToRoleMenu slug={c.slug} name={c.name} roles={roles} inRoles={inRoles} />
            <a href="#message" className="sp-btn sp-btn--ghost">
              Message
            </a>
            {inRoles[0] && (
              <Link href={`/recruit/roles/${inRoles[0].roleId}?tab=assessments`} className="sp-btn sp-btn--ghost">
                Send assessment
              </Link>
            )}
          </div>
        </header>
        <div className="pf-body">
          <div className="pf-main">
            {match && asked > 0 && (
              <div className="pf-sec">
                <h2>
                  How they match your brief · {asked - match.missing.length} of {asked}
                </h2>
                <ul className="ft-ev">
                  {match.facts.map((f) => (
                    <li key={f}>
                      <Check size={15} color="var(--cured)" aria-hidden="true" />
                      <span>{f}</span>
                    </li>
                  ))}
                  {match.evidence.map((e) => (
                    <li key={e.keyword}>
                      <Check size={15} color="var(--cured)" aria-hidden="true" />
                      <span>
                        <b>{e.keyword}</b> {e.where}
                      </span>
                    </li>
                  ))}
                  {match.missing.map((k) => (
                    <li key={k}>
                      <Minus size={15} aria-hidden="true" />
                      <span>
                        <b>{k}</b> not shown on the page. Ask {first}.
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(c.summary || c.competencies.length > 0) && (
              <div className="pf-sec">
                <h2>About</h2>
                {c.summary && <p className="rc-pre">{c.summary}</p>}
                {c.competencies.length > 0 && (
                  <ul className="ft-chips">
                    {c.competencies.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {c.projects.length > 0 && (
              <div className="pf-sec">
                <h2>Work evidence</h2>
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
            {(c.experiences.length > 0 || c.certifications.length > 0 || c.education.length > 0) && (
              <div className="pf-sec">
                <h2>Experience and certificates</h2>
                <ul className="rc-items">
                  {c.experiences.map((e, i) => (
                    <li key={`x${i}`}>
                      <b>
                        {e.role}, {e.company}
                      </b>
                      <span className="rc-dim">{e.years}</span>
                      {e.notes && <p className="rc-pre">{e.notes}</p>}
                    </li>
                  ))}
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
            <div className="pf-sec" id="message">
              <MessagePanel
                slug={c.slug}
                firstName={first}
                sender={`${recruiter.name}, ${recruiter.company}`}
                roles={inRoles.map((r) => ({ id: r.roleId, title: r.title, stage: r.stage }))}
              />
            </div>
          </div>
          <aside className="pf-side">
            <SummaryPanel slug={c.slug} search={search} searched={!isEmptySearch(filters)} />
            <div className="pf-sec">
              <h2>Your notes</h2>
              {notes.length === 0 ? (
                <p className="hr-fine">Add {first} to a role to keep a private note. Only you see it.</p>
              ) : (
                notes.map((n) => (
                  <MemberNote key={n.roleId} roleId={n.roleId} slug={c.slug} role={n.title} initial={n.note} />
                ))
              )}
            </div>
            <div className="pf-sec">
              <h2>History with you</h2>
              {inRoles.length === 0 && messages.length === 0 && <p className="hr-fine">Nothing yet.</p>}
              {inRoles.map((r) => (
                <span key={r.roleId} className="hr-fine" style={{ display: "block" }}>
                  In {r.title}: {STAGE_LABEL[r.stage]}
                </span>
              ))}
              {messages.map((m) => (
                <span key={m.createdAt} className="hr-fine" style={{ display: "block" }}>
                  You messaged {first} · <LocalTime iso={m.createdAt} format="date" />
                </span>
              ))}
            </div>
            <p className="hr-fine pf-priv">
              {first}&apos;s phone and email are never shown. Your message reaches them through Dosinex, and they reply
              to your email if interested. Facts here are written by {first} and not checked by Dosinex.
            </p>
          </aside>
        </div>
      </section>
    </main>
  );
}
