import { PASS_FILTER, PERSON_STATUS } from "@dosinex/recall/admin";
import { type AdminRole, can } from "@dosinex/shared";
import Link from "next/link";
import { Pager } from "@/components/admin/Pager";
import { PERSON_LABEL } from "@/components/admin/recall/figures";
import { GiveAccess } from "@/components/admin/recall/GiveAccess";
import { Head, PersonTag, RecallAway, TierTag } from "@/components/admin/recall/parts";
import { LocalTime } from "@/components/cms/LocalTime";
import { PAGE_SIZE, pageHref, recallPeopleQuery, type SearchParams } from "@/lib/admin-query";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

const PASS_LABEL: Record<(typeof PASS_FILTER)[number], string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
  given: "Given by an admin",
};
const PEOPLE = "/admin/recall/people";

/** Everyone in Recall. The page has already checked that this admin may look. */
export async function PeopleList({
  admin: { role, email },
  search,
}: {
  admin: { role: AdminRole; email: string };
  search: Promise<SearchParams>;
}) {
  const q = recallPeopleQuery(await search);
  const params = { q: q.q, status: q.status, pass: q.pass };
  const filtered = !!q.q || !!q.status || !!q.pass;
  const answer = await fromRecall(
    recallAdmin({ email }).people({
      search: q.q,
      status: q.status,
      pass: q.pass,
      page: q.page + 1,
      pageSize: PAGE_SIZE,
    }),
  );
  const opens = can(role, "recall.open");
  const decides = can(role, "recall.access");
  const head = (
    <Head title="People" note="Everyone in Recall, with or without a pass. Anyone with a Dosinex account can join.">
      {decides && !("problem" in answer) && <GiveAccess />}
    </Head>
  );
  if ("problem" in answer)
    return (
      <>
        {head}
        <RecallAway problem={answer.problem} retry={pageHref(PEOPLE, params, q.page)} />
      </>
    );
  const list = answer.data;
  return (
    <>
      {head}
      <form className="ad-filters" method="get" role="search" aria-label="Search people in Recall">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={q.q}
            placeholder={opens ? "Name or email" : "Name"}
          />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Status</span>
          <select className="ad-select" name="status" defaultValue={q.status ?? ""}>
            <option value="">Everyone</option>
            {PERSON_STATUS.map((s) => (
              <option key={s} value={s}>
                {PERSON_LABEL[s].label}
              </option>
            ))}
          </select>
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Pass</span>
          <select className="ad-select" name="pass" defaultValue={q.pass ?? ""}>
            <option value="">Any pass</option>
            {PASS_FILTER.map((p) => (
              <option key={p} value={p}>
                {PASS_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {filtered && (
          <Link href={PEOPLE} className="ad-more">
            Clear
          </Link>
        )}
      </form>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Status</th>
              <th scope="col">Pass</th>
              <th scope="col">Practices this week</th>
              <th scope="col">Last used</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((p) => {
              const name = p.name || (opens ? p.email : "Name not known yet");
              return (
                <tr key={p.id}>
                  <td data-label="Person">
                    {opens ? (
                      <Link href={`${PEOPLE}/${p.id}`} className="ad-name ad-name--row">
                        {name}
                      </Link>
                    ) : (
                      <b>{name}</b>
                    )}
                    {opens && p.name && <small>{p.email}</small>}
                  </td>
                  <td data-label="Status">
                    <PersonTag status={p.status} />
                  </td>
                  <td data-label="Pass">{p.tier ? <TierTag tier={p.tier} /> : "None"}</td>
                  <td data-label="Practices this week">{p.practicesThisWeek}</td>
                  <td data-label="Last used">
                    {p.lastSeenAt ? <LocalTime iso={p.lastSeenAt} format="date" /> : "Not yet"}
                  </td>
                </tr>
              );
            })}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={5} className="ad-empty-cell">
                  {filtered ? "Nobody matches. Try another name." : "Nobody is in Recall yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath={PEOPLE}
        params={params}
        page={list.page - 1}
        pages={list.totalPages}
        total={list.total}
        noun={list.total === 1 ? "person" : "people"}
      />
    </>
  );
}
