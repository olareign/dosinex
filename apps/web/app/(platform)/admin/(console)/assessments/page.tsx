import Link from "next/link";
import { AssessmentTag } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { LocalTime } from "@/components/cms/LocalTime";
import { assessmentsQuery, PAGE_SIZE, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { adminHiring } from "@/lib/store";

export const metadata = { title: "Assessments" };

export default async function AdminAssessments({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("assessments.view");
  const query = assessmentsQuery(await searchParams);
  const { rows, total } = await adminHiring().assessments({ ...query, pageSize: PAGE_SIZE }, new Date());
  const filtered = Boolean(query.q || query.status);

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Assessments</h1>
          <p>Every test recruiters have made, and how many people took it.</p>
        </div>
      </header>

      <form className="ad-filters" method="get" role="search" aria-label="Filter assessments">
        <label className="ad-field ad-field--grow">
          <span>Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder="Title, role, recruiter or company"
          />
        </label>
        <label className="ad-field">
          <span>Status</span>
          <select className="ad-select" name="status" defaultValue={query.status ?? ""}>
            <option value="">Any status</option>
            <option value="draft">Not sent</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <button type="submit" className="sp-btn sp-btn--primary sp-btn--sm">
          Apply
        </button>
        {filtered && (
          <Link href="/admin/assessments" className="ad-more">
            Clear
          </Link>
        )}
      </form>

      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Assessment</th>
              <th scope="col">Recruiter</th>
              <th scope="col">Status</th>
              <th scope="col">Closes</th>
              <th scope="col">Questions</th>
              <th scope="col">Submitted</th>
              <th scope="col">
                <span className="sp-visually-hidden">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td data-label="Assessment">
                  <Link href={`/admin/assessments/${a.id}`} className="ad-name">
                    {a.title}
                  </Link>
                  <small>For {a.roleTitle}</small>
                </td>
                <td data-label="Recruiter">
                  <span>
                    <Link href={`/admin/recruiters/${a.recruiterId}`}>{a.recruiterName}</Link>
                    <small>{a.company}</small>
                  </span>
                </td>
                <td data-label="Status">
                  <AssessmentTag status={a.status} />
                </td>
                <td data-label="Closes">{a.closesAt ? <LocalTime iso={a.closesAt} format="date" /> : "Not set"}</td>
                <td data-label="Questions">{a.questions}</td>
                <td data-label="Submitted">
                  {a.submitted} of {a.invited}
                </td>
                <td className="ad-row-action">
                  <Link href={`/admin/assessments/${a.id}`} className="sp-btn sp-btn--sm">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="ad-empty-cell">
                  {filtered ? "No assessment matches those filters." : "No recruiter has made an assessment yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/assessments"
        params={{ q: query.q, status: query.status }}
        page={query.page}
        pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        noun="assessments"
      />
    </>
  );
}
