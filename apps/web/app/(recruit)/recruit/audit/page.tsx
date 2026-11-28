import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { FilterBar } from "@/components/recruit/FilterBar";
import { auditFor, type AuditKind } from "@/lib/hiring";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Audit trail" };

const GROUP: Record<AuditKind, string> = {
  stage: "people",
  mark: "assessments",
  sent: "assessments",
  submitted: "assessments",
  message: "messages",
};

type Props = { searchParams: Promise<{ f?: string; s?: string; sort?: string; page?: string }> };

/** Every action on the account, kept and never edited. Built from the append-only records. */
export default async function Audit({ searchParams }: Props) {
  const sp = await searchParams;
  const { recruiter } = await getRecruitContext();
  const all = await auditFor(recruiter, 1000);
  const q = (sp.s ?? "").trim().toLowerCase();
  const rows = all
    .filter((e) => !sp.f || GROUP[e.kind] === sp.f)
    .filter((e) => !q || `${e.what} ${e.about}`.toLowerCase().includes(q))
    .sort((a, b) => (sp.sort === "oldest" ? a.at.localeCompare(b.at) : 0));
  const view = paginate(rows, Math.max(1, Number.parseInt(sp.page ?? "", 10) || 1), 25);
  const n = (g: string) => all.filter((e) => GROUP[e.kind] === g).length;
  const pageHref = (p: number) => {
    const u = new URLSearchParams();
    if (sp.f) u.set("f", sp.f);
    if (sp.s) u.set("s", sp.s);
    if (sp.sort) u.set("sort", sp.sort);
    u.set("page", String(p));
    return `/recruit/audit?${u}`;
  };
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Audit trail</h1>
          <p>Every action on your account, kept and never edited: moves, marks, assessments sent and messages.</p>
        </div>
      </div>
      <FilterBar
        segments={[
          { value: "", label: "All", count: all.length },
          { value: "people", label: "People", count: n("people") },
          { value: "assessments", label: "Assessments", count: n("assessments") },
          { value: "messages", label: "Messages", count: n("messages") },
        ]}
        searchPlaceholder="Search a name, role or action"
        sorts={[
          { value: "", label: "Newest" },
          { value: "oldest", label: "Oldest" },
        ]}
      />
      <section className="hr-card" aria-label="Audit trail">
        <div style={{ overflowX: "auto" }}>
          <table className="hr-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
                <th className="hr-hide-sm">About</th>
              </tr>
            </thead>
            <tbody>
              {view.items.map((e) => (
                <tr key={`${e.kind}-${e.at}-${e.slug}-${e.what}`}>
                  <td className="hr-fine" style={{ whiteSpace: "nowrap" }}>
                    <LocalTime iso={e.at} format="datetime" />
                  </td>
                  <td>{e.who === "you" ? "You" : "Candidate"}</td>
                  <td>{e.what}</td>
                  <td className="hr-hide-sm hr-muted">{e.about}</td>
                </tr>
              ))}
              {view.items.length === 0 && (
                <tr>
                  <td colSpan={4} className="hr-muted">
                    {all.length ? "Nothing matches that filter." : "Nothing recorded yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {view.pages > 1 && (
          <nav className="rc-pager" aria-label="Pages">
            {view.page > 1 && <Link href={pageHref(view.page - 1)}>Previous</Link>}
            <span>
              {view.from}–{view.to} of {view.total}
            </span>
            {view.page < view.pages && <Link href={pageHref(view.page + 1)}>Next</Link>}
          </nav>
        )}
      </section>
      <p className="hr-fine">
        Read from records that can only be added to, never changed. Sign-ins and team actions join this list when team
        accounts open.
      </p>
    </main>
  );
}
