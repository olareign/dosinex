import Link from "next/link";
import { NoteForm } from "@/components/recruit/NoteForm";
import { SaveButton } from "@/components/recruit/SaveButton";
import { discoverableCandidates } from "@/lib/discovery";
import { getRecruitContext } from "@/lib/recruit-context";
import { recruiters } from "@/lib/store";

export const metadata = { title: "Shortlist" };

/**
 * Saved candidates side by side: the same few facts for each, so they can be compared at a glance, with the
 * recruiter's own note. Someone who later turns off being found shows as "no longer available" instead of vanishing.
 */
export default async function ShortlistPage() {
  const { email, recruiter } = await getRecruitContext();
  const [entries, pool] = await Promise.all([recruiters().shortlist(email), discoverableCandidates(recruiter.isDemo)]);
  const bySlug = new Map(pool.map((c) => [c.slug, c]));

  return (
    <main className="rc-page">
      <h1 className="rc-title">Shortlist</h1>
      {entries.length === 0 ? (
        <p className="rc-empty">
          Nobody saved yet. <Link href="/recruit/find">Search for professionals</Link> and press Save on anyone you want
          to come back to.
        </p>
      ) : (
        <div className="rc-compare-wrap">
          <table className="rc-compare">
            <thead>
              <tr>
                <th scope="col">Professional</th>
                <th scope="col">Place</th>
                <th scope="col">Years</th>
                <th scope="col">Key skills</th>
                <th scope="col">Projects</th>
                <th scope="col">Your note</th>
                <th scope="col">
                  <span className="sp-visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const c = bySlug.get(e.slug);
                if (!c) {
                  return (
                    <tr key={e.slug} className="rc-gone">
                      <td colSpan={5}>
                        <b>/{e.slug}</b> is no longer available in search.
                      </td>
                      <td>{e.note}</td>
                      <td>
                        <SaveButton slug={e.slug} saved name={e.slug} />
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={e.slug}>
                    <th scope="row" data-label="Professional">
                      <Link href={`/recruit/candidates/${c.slug}`}>{c.name}</Link>
                      <small>{c.headline}</small>
                    </th>
                    <td data-label="Place">{c.location || "—"}</td>
                    <td data-label="Years">{c.yearsExperience || "—"}</td>
                    <td data-label="Key skills">{c.competencies.join(", ") || "—"}</td>
                    <td data-label="Projects">
                      {c.projects.length}
                      {c.projects[0] && <small>Latest: {c.projects[0].title}</small>}
                    </td>
                    <td data-label="Your note">
                      <NoteForm slug={c.slug} note={e.note} />
                    </td>
                    <td>
                      <SaveButton slug={c.slug} saved name={c.name} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
