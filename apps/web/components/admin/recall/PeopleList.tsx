import { PERSON_STATUS } from "@dosinex/recall/admin";
import { type AdminRole, can } from "@dosinex/shared";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { Pager } from "@/components/admin/Pager";
import { PERSON_LABEL } from "@/components/admin/recall/figures";
import { GiveAccess } from "@/components/admin/recall/GiveAccess";
import { Head, PersonTag, RecallAway } from "@/components/admin/recall/parts";
import { LocalTime } from "@/components/cms/LocalTime";
import { recallAccessAction } from "@/app/(platform)/admin/recall-actions";
import { PAGE_SIZE, pageHref, recallPeopleQuery, type SearchParams } from "@/lib/admin-query";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

const PEOPLE = "/admin/recall/people";
const WAITING = "/admin/recall/waiting";

/** Everyone in Recall, or only those who asked to come in. The page has already checked that this admin may look. */
export async function PeopleList({
  admin: { role, email },
  waiting,
  search,
}: {
  admin: { role: AdminRole; email: string };
  waiting?: true;
  search: Promise<SearchParams>;
}) {
  const asked = recallPeopleQuery(await search);
  const q = waiting ? { ...asked, status: "waiting" as const } : asked;
  const HERE = waiting ? WAITING : PEOPLE;
  const params = waiting ? { q: q.q } : { q: q.q, status: q.status };
  const filtered = !!q.q || (!waiting && !!q.status);
  const answer = await fromRecall(
    recallAdmin({ email }).people({ search: q.q, status: q.status, page: q.page + 1, pageSize: PAGE_SIZE }),
  );
  const opens = can(role, "recall.open");
  const decides = can(role, "recall.access");
  const head = (
    <Head
      title={waiting ? "Waiting list" : "People"}
      note={
        waiting
          ? "People who signed up or asked to come in while Recall was a private test."
          : "Everyone in Recall, with or without a pass, and the people waiting to come in."
      }
    >
      {decides && !("problem" in answer) && <GiveAccess />}
    </Head>
  );
  if ("problem" in answer)
    return (
      <>
        {head}
        <RecallAway problem={answer.problem} retry={pageHref(HERE, params, q.page)} />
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
        {!waiting && (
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
        )}
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {filtered && (
          <Link href={HERE} className="ad-more">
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
              <th scope="col">Practices this week</th>
              <th scope="col">Last used</th>
              {decides && (
                <th scope="col">
                  <span className="sp-visually-hidden">Decide</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {list.items.map((p) => {
              const name = p.name || (opens ? p.email : "Name not known yet");
              return (
                <tr key={p.id}>
                  <td data-label="Person">
                    {opens && p.status !== "waiting" ? (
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
                  <td data-label="Practices this week">{p.practicesThisWeek}</td>
                  <td data-label="Last used">
                    {p.status === "waiting" && p.askedAt ? (
                      <>
                        Asked <LocalTime iso={p.askedAt} format="date" />
                      </>
                    ) : p.lastSeenAt ? (
                      <LocalTime iso={p.lastSeenAt} format="date" />
                    ) : (
                      "Not yet"
                    )}
                  </td>
                  {decides && (
                    <td className="ad-row-action">
                      {p.status === "waiting" && (
                        <span className="adr-decide">
                          <ActionButton
                            label="Give access"
                            pendingLabel="Giving…"
                            primary
                            action={recallAccessAction}
                            args={[p.id, "free"]}
                            ariaLabel={`Give ${name} access`}
                            confirm={{
                              title: `Give ${name} access?`,
                              body: "They can open Recall straight away. No email is sent, so tell them yourself.",
                              confirmLabel: "Give access",
                            }}
                          />
                          <ActionButton
                            label="Not now"
                            action={recallAccessAction}
                            args={[p.id, "dismissed"]}
                            ariaLabel={`Not now for ${name}`}
                            confirm={{
                              title: `Not now for ${name}?`,
                              body: "They leave this list. They can ask again, and you can still add them later.",
                              confirmLabel: "Take off the list",
                            }}
                          />
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={decides ? 5 : 4} className="ad-empty-cell">
                  {filtered
                    ? "Nobody matches. Try another name."
                    : waiting
                      ? "Nobody is waiting. New requests show here."
                      : "Nobody is in Recall yet. Give someone access to start the test."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath={HERE}
        params={params}
        page={list.page - 1}
        pages={list.totalPages}
        total={list.total}
        noun={list.total === 1 ? "person" : "people"}
      />
    </>
  );
}
