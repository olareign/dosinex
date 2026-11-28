import Link from "next/link";
import { notFound } from "next/navigation";
import { MessagePanel } from "@/components/recruit/MessagePanel";
import { SaveButton } from "@/components/recruit/SaveButton";
import { SummaryPanel } from "@/components/recruit/SummaryPanel";
import { filtersFromParams, filtersToParams, isEmptySearch } from "@/content/discovery";
import { Slug } from "@/content/schemas";
import { discoverableCandidate } from "@/lib/discovery";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring, recruiters } from "@/lib/store";
import { AddToRole } from "@/components/hiring/RoleControls";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// A neutral title: the name is only shown once access has been checked, inside the page.
export const metadata = { title: "Candidate" };

export default async function CandidatePage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { email, recruiter, access } = await getRecruitContext();
  const parsed = Slug.safeParse(slug);
  // Not opted in, unpublished, suspended, or (for a demo recruiter) not a demo page: the same 404 for all of them.
  const c = parsed.success && access.active ? await discoverableCandidate(parsed.data, recruiter.isDemo) : null;
  if (!c) notFound();
  const filters = filtersFromParams(await searchParams);
  const search = filtersToParams(filters).toString();
  const entry = (await recruiters().shortlist(email)).find((e) => e.slug === c.slug);
  const [roleList, inRoles] = await Promise.all([hiring().listRoles(email), hiring().rolesFor(email, c.slug)]);
  const roles = roleList.filter((r) => !r.closedAt).map((r) => ({ id: r.id, title: r.title }));

  return (
    <main className="rc-page rc-profile">
      <Link href={`/recruit/find${search ? `?${search}` : ""}`} className="rc-back">
        ← Back to results
      </Link>
      <header className="rc-profile-head">
        <div>
          <h1 className="rc-title">{c.name}</h1>
          <p className="rc-lead">{c.headline}</p>
          <p className="rc-dim">
            {[c.location, c.yearsExperience ? `${c.yearsExperience} years of experience` : "", c.availability]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="rc-profile-actions">
          <AddToRole slug={c.slug} name={c.name} roles={roles} inRoles={inRoles} />
          <SaveButton slug={c.slug} saved={Boolean(entry)} name={c.name} />
          <a href={`/${c.slug}`} target="_blank" rel="noopener" className="sp-btn sp-btn--ghost">
            Open public page
          </a>
        </div>
      </header>

      <SummaryPanel slug={c.slug} search={search} searched={!isEmptySearch(filters)} />

      {c.summary && (
        <section className="rc-block">
          <h2>About</h2>
          <p className="rc-pre">{c.summary}</p>
        </section>
      )}
      {c.competencies.length > 0 && (
        <section className="rc-block">
          <h2>Key skills</h2>
          <ul className="rc-tags">
            {c.competencies.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      {c.projects.length > 0 && (
        <section className="rc-block">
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
        </section>
      )}
      {c.experiences.length > 0 && (
        <section className="rc-block">
          <h2>Experience</h2>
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
        </section>
      )}
      {(c.certifications.length > 0 || c.education.length > 0) && (
        <section className="rc-block">
          <h2>Certificates and education</h2>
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
        </section>
      )}

      <MessagePanel slug={c.slug} firstName={c.name.split(" ")[0] ?? c.name} />
      <p className="rc-fine">
        Facts on this page are written by {c.name.split(" ")[0]} and have not been checked by Dosinex. You decide who to
        contact and hire.
      </p>
    </main>
  );
}
