import { type RecallShare, sayTime } from "@dosinex/recall";
import { featureWorks } from "@dosinex/recall/admin";
import { can } from "@dosinex/shared";
import Link from "next/link";
import { Fragment } from "react";
import { shareEmailsAction, stopRecallShareAction } from "@/app/(platform)/admin/recall-actions";
import { ActionButton } from "@/components/admin/ActionButton";
import { Chip } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { Head, RecallAway } from "@/components/admin/recall/parts";
import { LocalTime } from "@/components/cms/LocalTime";
import type { Tone } from "@/lib/admin-dashboard";
import { PAGE_SIZE, recallSharesQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";
import { outgoing } from "@/lib/store";

const HERE = "/admin/recall/shared";
export const metadata = { title: "Shared passes" };

/** What the free plan of our email service sends in a day. */
const EMAILS_A_DAY = 100;
const STATE: Record<RecallShare["people"][number]["state"], { label: string; tone: Tone }> = {
  on: { label: "Using it", tone: "green" },
  waiting: { label: "Link not opened", tone: "grey" },
  expired: { label: "Link ran out", tone: "grey" },
  stopped: { label: "Stopped", tone: "grey" },
};

export default async function SharedPassesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin("recall.open");
  const q = recallSharesQuery(await searchParams);
  const api = recallAdmin(admin);
  const [answer, saved, sent] = await Promise.all([
    fromRecall(api.shares({ search: q.q, state: q.state, sort: q.sort, page: q.page + 1, pageSize: PAGE_SIZE })),
    fromRecall(api.settings()),
    outgoing().counts(new Date()),
  ]);
  const head = <Head title="Shared passes" note="Who shares, with how many people, and how much is used." />;
  if ("problem" in answer || "problem" in saved)
    return (
      <>
        {head}
        <RecallAway
          problem={"problem" in answer ? answer.problem : (saved as { problem: never }).problem}
          retry={HERE}
        />
      </>
    );
  const list = answer.data;
  const { features } = saved.data.settings;
  const sharing = featureWorks(features, "sharing");
  const filtered = Boolean(q.q || q.state);
  const params = { q: q.q, state: q.state, sort: q.sort };
  const at = (open?: string) => {
    const to = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v ? [[k, v]] : [])));
    if (q.page) to.set("page", String(q.page + 1));
    if (open) to.set("open", open);
    return `${HERE}?${to}`;
  };
  return (
    <>
      {head}
      <section className="ad-card ad-mail" aria-labelledby="by-email">
        <div className="ad-mail-head">
          <h2 id="by-email">Send invites by email</h2>
          <Chip tone={features.shareEmails && sharing ? "green" : "grey"}>
            {!sharing ? "Sharing is off" : features.shareEmails ? "On" : "Off"}
          </Chip>
        </div>
        <p>
          {!sharing
            ? "Sharing starts when Selling passes and Sharing a 30-day pass are both on, in Plans & features."
            : features.shareEmails
              ? "People can copy the link or have it emailed."
              : "People can only copy the link, so sharing uses no emails."}
        </p>
        <div className="adr-sent">
          <p>
            {sent.resend} of {EMAILS_A_DAY} emails sent today, for Dosinex and Recall together
          </p>
          <span
            className="adr-meter"
            data-tone={sent.resend >= EMAILS_A_DAY ? "red" : sent.resend >= EMAILS_A_DAY * 0.8 ? "amber" : undefined}
            aria-hidden
          >
            <i style={{ width: `${Math.min(100, (sent.resend / EMAILS_A_DAY) * 100)}%` }} />
          </span>
        </div>
        {can(admin.role, "recall.manage") && (
          <div className="ad-inline">
            <ActionButton
              label={features.shareEmails ? "Switch off" : "Switch on"}
              pendingLabel="Saving…"
              primary={!features.shareEmails}
              action={shareEmailsAction}
              args={[!features.shareEmails]}
              ariaLabel={`Switch invites by email ${features.shareEmails ? "off" : "on"}`}
              askCode
              confirm={{
                title: features.shareEmails ? "Stop sending invites by email?" : "Send invites by email?",
                body: features.shareEmails
                  ? "People can still copy the link and send it themselves."
                  : "Each invite uses one of the day's emails. One person can send at most 10 a day.",
                confirmLabel: features.shareEmails ? "Switch off" : "Switch on",
              }}
            />
          </div>
        )}
      </section>
      <form className="ad-filters" method="get" role="search" aria-label="Filter shared passes">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input className="sp-input" type="search" name="q" defaultValue={q.q} placeholder="Owner or friend" />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Status</span>
          <select className="ad-select" name="state" defaultValue={q.state ?? ""}>
            <option value="">Any pass</option>
            <option value="running">Running</option>
            <option value="ended">Ended</option>
          </select>
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Order</span>
          <select className="ad-select" name="sort" defaultValue={q.sort ?? "newest"}>
            <option value="newest">Newest first</option>
            <option value="ending">Ending soonest</option>
            <option value="hours">Most hours shared</option>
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
              <th scope="col">Owner</th>
              <th scope="col">People</th>
              <th scope="col">Hours shared</th>
              <th scope="col">Used by them</th>
              <th scope="col">Ends</th>
              <th scope="col">
                <span className="sp-visually-hidden">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((s) => {
              const open = q.open === s.passId;
              const owner = s.owner?.name || s.owner?.email || "Closed account";
              return (
                <Fragment key={s.passId}>
                  <tr>
                    <td data-label="Owner">
                      {s.owner ? (
                        <Link href={`/admin/recall/people/${s.owner.id}`} className="ad-name">
                          {owner}
                        </Link>
                      ) : (
                        owner
                      )}
                      {s.owner?.name && <small className="rc-email">{s.owner.email}</small>}
                    </td>
                    <td data-label="People">{s.places} of 4</td>
                    <td data-label="Hours shared">{sayTime(s.sharedSeconds)}</td>
                    <td data-label="Used by them">{sayTime(s.usedSeconds)}</td>
                    <td data-label="Ends">
                      <LocalTime iso={s.endsAt} format="date" />
                    </td>
                    <td className="ad-row-action">
                      <Link
                        className="sp-btn sp-btn--sm"
                        href={at(open ? undefined : s.passId)}
                        scroll={false}
                        aria-expanded={open}
                        aria-label={`${open ? "Close" : "Open"} ${owner}'s pass`}
                      >
                        {open ? "Close" : "Open"}
                      </Link>
                    </td>
                  </tr>
                  {open && (
                    <tr className="adr-open">
                      <td colSpan={6}>
                        <ul className="adr-sharers" aria-label={`People on ${owner}'s pass`}>
                          {s.people.map((p) => (
                            <li key={p.id}>
                              <span>
                                {p.guest ? (
                                  <Link href={`/admin/recall/people/${p.guest.id}`} className="ad-name">
                                    {p.name}
                                  </Link>
                                ) : (
                                  p.name
                                )}
                                {p.guest && <small>{p.guest.email}</small>}
                              </span>
                              <span>
                                {sayTime(p.usedSeconds)} used of {sayTime(p.seconds)}
                              </span>
                              <span>
                                <Chip tone={STATE[p.state].tone}>{STATE[p.state].label}</Chip>
                              </span>
                              <span>
                                {s.running && p.state !== "stopped" && can(admin.role, "recall.help") && (
                                  <ActionButton
                                    label="Stop"
                                    pendingLabel="Stopping…"
                                    danger
                                    action={stopRecallShareAction}
                                    args={[p.id]}
                                    ariaLabel={`Stop sharing with ${p.name}`}
                                    confirm={{
                                      title: `Stop ${owner} sharing with ${p.name}?`,
                                      body: "It ends at once, even during a call. The hours not used go back to the owner.",
                                      confirmLabel: "Stop sharing",
                                    }}
                                  />
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={6} className="ad-empty-cell">
                  {filtered ? "No shared pass matches those filters." : "Nobody shares a pass yet."}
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
        noun={list.total === 1 ? "shared pass" : "shared passes"}
      />
      <p className="ad-note">You see hours here, and never anyone&apos;s calls.</p>
    </>
  );
}
