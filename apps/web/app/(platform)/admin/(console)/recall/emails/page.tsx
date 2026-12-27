import { EMAIL_KIND_LABEL, EMAIL_KINDS } from "@dosinex/recall/admin";
import { can } from "@dosinex/shared";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { Chip } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { EMAIL_LABEL, EMAIL_WHY } from "@/components/admin/recall/figures";
import { Head, RecallAway } from "@/components/admin/recall/parts";
import { sendRecallEmailAction } from "@/app/(platform)/admin/recall-actions";
import { LocalTime } from "@/components/cms/LocalTime";
import { PAGE_SIZE, recallEmailsQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

const HERE = "/admin/recall/emails";
export const metadata = { title: "Recall emails" };

export default async function RecallEmailsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin("recall.open");
  const q = recallEmailsQuery(await searchParams);
  const answer = await fromRecall(
    recallAdmin(admin).emails({ search: q.q, state: q.state, kind: q.kind, page: q.page + 1, pageSize: PAGE_SIZE }),
  );
  const head = (
    <Head
      title="Recall emails"
      note="A welcome, a receipt for each pass, a reminder before a pass ends, and invites to shared hours. They go out by themselves. Switch them off in Plans & features."
    />
  );
  if ("problem" in answer)
    return (
      <>
        {head}
        <RecallAway problem={answer.problem} retry={HERE} />
      </>
    );
  const list = answer.data;
  const filtered = Boolean(q.q || q.state || q.kind);
  return (
    <>
      {head}
      <form className="ad-filters" method="get" role="search" aria-label="Filter Recall emails">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input className="sp-input" type="search" name="q" defaultValue={q.q} placeholder="Name or email" />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Email</span>
          <select className="ad-select" name="kind" defaultValue={q.kind ?? ""}>
            <option value="">Any email</option>
            {EMAIL_KINDS.map((k) => (
              <option key={k} value={k}>
                {EMAIL_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Status</span>
          <select className="ad-select" name="state" defaultValue={q.state ?? ""}>
            <option value="">Any status</option>
            <option value="sent">{EMAIL_LABEL.sent.label}</option>
            <option value="waiting">{EMAIL_LABEL.waiting.label}</option>
            <option value="failed">{EMAIL_LABEL.failed.label}</option>
          </select>
        </label>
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
              <th scope="col">To</th>
              <th scope="col">Email</th>
              <th scope="col">Status</th>
              <th scope="col">When</th>
              <th scope="col">
                <span className="sp-visually-hidden">Send again</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((e) => {
              const name = e.person.name || e.person.email;
              const what = EMAIL_KIND_LABEL[e.kind].toLowerCase();
              return (
                <tr key={e.id}>
                  <td data-label="To">
                    <Link href={`/admin/recall/people/${e.person.id}`} className="ad-name">
                      {name}
                    </Link>
                    {e.to ? (
                      <small className="rc-email">Invited {e.to}</small>
                    ) : (
                      e.person.name && <small className="rc-email">{e.person.email}</small>
                    )}
                  </td>
                  <td data-label="Email">{EMAIL_KIND_LABEL[e.kind]}</td>
                  <td data-label="Status">
                    <Chip tone={EMAIL_LABEL[e.state].tone}>{EMAIL_LABEL[e.state].label}</Chip>
                    {e.why && <small>{EMAIL_WHY[e.why]}</small>}
                  </td>
                  <td data-label="When">
                    <LocalTime iso={e.doneAt ?? e.createdAt} format="datetime" />
                  </td>
                  <td className="ad-row-action">
                    {e.state === "failed" && can(admin.role, "recall.help") && (
                      <ActionButton
                        label="Send again"
                        pendingLabel="Sending…"
                        action={sendRecallEmailAction}
                        args={[e.id]}
                        ariaLabel={`Send the ${what} email to ${name} again`}
                        confirm={{
                          title: `Send this email to ${name}?`,
                          body: `${EMAIL_WHY[e.why ?? "refused"]}. This sends the ${what} email to ${e.to ?? e.person.email} again.`,
                          confirmLabel: "Send it",
                        }}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={5} className="ad-empty-cell">
                  {filtered
                    ? "No email matches those filters."
                    : "No emails yet. The first goes out when someone joins."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath={HERE}
        params={{ q: q.q, state: q.state, kind: q.kind }}
        page={list.page - 1}
        pages={list.totalPages}
        total={list.total}
        noun={list.total === 1 ? "email" : "emails"}
      />
    </>
  );
}
