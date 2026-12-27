import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { Chip } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { LocalTime } from "@/components/cms/LocalTime";
import {
  removeEmailAction,
  sendEmailAgainAction,
  sendWaitingAction,
  setGmailAction,
  testGmailAction,
} from "@/app/(platform)/admin/email-actions";
import type { Tone } from "@/lib/admin-dashboard";
import { outgoingQuery, PAGE_SIZE, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { gmailSetup } from "@/lib/gmail";
import { OUTGOING_STATES, type OutgoingState, type OutgoingWhy } from "@/lib/outgoing-states";
import { outgoing } from "@/lib/store";

export const metadata = { title: "Emails" };
// Sending what is waiting can take a while.
export const maxDuration = 60;

const HERE = "/admin/emails";
const n = (value: number) => value.toLocaleString("en");

const STATE: Record<OutgoingState, { label: string; tone: Tone }> = {
  waiting: { label: "Waiting", tone: "amber" },
  sending: { label: "Sending", tone: "blue" },
  sent: { label: "Sent", tone: "green" },
  failed: { label: "Did not go", tone: "red" },
  unsure: { label: "May have gone", tone: "red" },
  removed: { label: "Removed", tone: "grey" },
};
const WHY: Record<OutgoingWhy, string> = {
  limit: "No room yet. It goes out by itself.",
  gmail_login: "Gmail did not accept the app password.",
  refused: "The address was refused.",
  no_answer: "No clear answer came back.",
  too_old: "It waited three days.",
  unreadable: "It can no longer be read.",
};

export default async function AdminEmails({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdmin("system.manage");
  const q = outgoingQuery(await searchParams);
  const [counts, on, { rows, total }] = await Promise.all([
    outgoing().counts(new Date()),
    outgoing().gmailOn(),
    outgoing().search({ ...q, pageSize: PAGE_SIZE }),
  ]);
  const gmail = gmailSetup();
  const filtered = Boolean(q.q || q.state);
  const kpis = [
    { label: "Resend, today", value: counts.resend },
    { label: "Gmail, today", value: counts.gmail },
    { label: "Waiting to go", value: counts.waiting, tone: counts.waiting ? "amber" : "green" },
    { label: "Did not go out", value: counts.stopped, tone: counts.stopped ? "red" : "green" },
  ];
  const status: { label: string; tone: Tone } =
    gmail.state === "wrong" || (gmail.state === "ready" && counts.login > 0)
      ? { label: "Needs fixing", tone: "red" }
      : gmail.state === "missing"
        ? { label: "Not set up", tone: "grey" }
        : on
          ? { label: "On", tone: "green" }
          : { label: "Off", tone: "grey" };

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Emails</h1>
          <p>
            Resend sends every email. When its daily limit is reached, Gmail takes over. If both are full, emails wait
            here and go out by themselves.
          </p>
        </div>
      </header>

      <ul className="ad-kpis">
        {kpis.map((k) => (
          <li key={k.label} className={k.tone && `ad-kpi--${k.tone}`}>
            <div className="ad-kpi">
              <span>{k.label}</span>
              <b>{n(k.value)}</b>
            </div>
          </li>
        ))}
      </ul>

      <section className="ad-card ad-mail" aria-labelledby="gmail-title">
        <div className="ad-mail-head">
          <h2 id="gmail-title">Gmail backup</h2>
          <Chip tone={status.tone}>{status.label}</Chip>
        </div>
        {gmail.state === "ready" ? (
          <p>
            {counts.login > 0
              ? "Gmail did not accept the app password. Make a new one in your Google account and replace GMAIL_APP_PASSWORD in Vercel."
              : on
                ? `Emails over the limit go out from ${gmail.user}.`
                : "Emails over the limit wait until Resend has room again."}
          </p>
        ) : gmail.state === "wrong" ? (
          <p>
            Something in Vercel is not right. GMAIL_USER must be a full Gmail address, and GMAIL_APP_PASSWORD the 16
            letters Google gave you, not your normal password.
          </p>
        ) : (
          <ol>
            <li>In a Gmail account you own, switch on 2-Step Verification.</li>
            <li>In that Google account, open App passwords and make one called Dosinex.</li>
            <li>
              In Vercel, open the dosinex project and add GMAIL_USER (the address) and GMAIL_APP_PASSWORD (the 16
              letters). Then deploy again.
            </li>
          </ol>
        )}
        {gmail.state === "ready" && (
          <div className="ad-inline">
            <ActionButton
              label={on ? "Switch off" : "Switch on"}
              pendingLabel="Saving…"
              primary={!on}
              action={setGmailAction}
              args={[!on]}
              ariaLabel={`Switch the Gmail backup ${on ? "off" : "on"}`}
            />
            <ActionButton
              label="Send me a test email"
              pendingLabel="Sending…"
              action={testGmailAction}
              args={[]}
              ariaLabel="Send me a test email through Gmail"
            />
          </div>
        )}
      </section>

      <form className="ad-filters" method="get" role="search" aria-label="Filter emails">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input className="sp-input" type="search" name="q" defaultValue={q.q} placeholder="Address or subject" />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Status</span>
          <select className="ad-select" name="state" defaultValue={q.state ?? ""}>
            <option value="">Any status</option>
            {OUTGOING_STATES.map((s) => (
              <option key={s} value={s}>
                {STATE[s].label}
              </option>
            ))}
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

      {counts.waiting > 0 && (
        <div className="ad-inline">
          <ActionButton
            label="Send waiting emails now"
            pendingLabel="Sending…"
            action={sendWaitingAction}
            args={[]}
            confirm={{
              title: "Send the waiting emails now?",
              body: `Tries ${counts.waiting === 1 ? "the 1 email" : `the ${n(counts.waiting)} emails`} that could not go out yet, oldest first.`,
              confirmLabel: "Send now",
            }}
          />
        </div>
      )}

      <div className="ad-table-wrap">
        <table className="ad-table ad-mail-list">
          <thead>
            <tr>
              <th scope="col">To</th>
              <th scope="col">Subject</th>
              <th scope="col">Status</th>
              <th scope="col">When</th>
              <th scope="col">
                <span className="sp-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td data-label="To">
                  <b className="ad-mail-to">{e.to}</b>
                </td>
                <td data-label="Subject">{e.subject}</td>
                <td data-label="Status">
                  <Chip tone={STATE[e.state].tone}>{STATE[e.state].label}</Chip>
                  {e.why && <small>{WHY[e.why]}</small>}
                  {e.state === "sent" && e.via && <small>By {e.via === "gmail" ? "Gmail" : "Resend"}</small>}
                </td>
                <td data-label="When">
                  <LocalTime iso={e.doneAt ?? e.createdAt} format="datetime" />
                </td>
                <td className="ad-row-action">
                  {(e.state === "failed" || e.state === "unsure") && e.why !== "unreadable" && (
                    <ActionButton
                      label="Try again"
                      pendingLabel="Sending…"
                      action={sendEmailAgainAction}
                      args={[e.id]}
                      ariaLabel={`Send the email to ${e.to} again`}
                      confirm={{
                        title: "Send this email again?",
                        body:
                          e.state === "unsure"
                            ? `It may have reached ${e.to} already. Sending it again could give them two.`
                            : `This sends “${e.subject}” to ${e.to}.`,
                        confirmLabel: "Send it",
                      }}
                    />
                  )}
                  {(e.state === "waiting" || e.state === "failed" || e.state === "unsure") && (
                    <ActionButton
                      label="Remove"
                      pendingLabel="Removing…"
                      danger
                      action={removeEmailAction}
                      args={[e.id]}
                      ariaLabel={`Remove the email to ${e.to}`}
                      confirm={{
                        title: "Remove this email?",
                        body: `“${e.subject}” will not be sent to ${e.to}. This can’t be undone.`,
                        confirmLabel: "Remove",
                      }}
                    />
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="ad-empty-cell">
                  {filtered
                    ? "No email matches those filters."
                    : "No email has had to wait. They all went straight out."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath={HERE}
        params={{ q: q.q, state: q.state }}
        page={q.page}
        pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        noun={total === 1 ? "email" : "emails"}
      />
    </>
  );
}
