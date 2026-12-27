import { PASS_DAYS, passName } from "@dosinex/recall";
import { can } from "@dosinex/shared";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { PaymentTag } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { BarChart } from "@/components/admin/recall/BarChart";
import { count, RANGE_LABEL, sum } from "@/components/admin/recall/figures";
import { Change, Head, Kpis, Panel, RangeSwitch, RecallAway } from "@/components/admin/recall/parts";
import { checkPassAction } from "@/app/(platform)/admin/recall-actions";
import { LocalTime } from "@/components/cms/LocalTime";
import { formatNaira } from "@/content/billing";
import { PAGE_SIZE, recallPaymentsQuery, recallRange, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

const HERE = "/admin/recall/income";
export const metadata = { title: "Recall income" };

export default async function RecallIncomePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin("payments.view");
  const sp = await searchParams;
  const range = recallRange(sp);
  const q = recallPaymentsQuery(sp);
  const api = recallAdmin(admin);
  const answer = await fromRecall(
    Promise.all([
      api.income(range),
      api.payments({ search: q.q, status: q.status, days: q.pass, page: q.page + 1, pageSize: PAGE_SIZE }),
    ]),
  );
  const head = (
    <Head title="Recall income" note="Passes sold for Recall. Only Paystack can say that a payment was made.">
      <RangeSwitch path={HERE} range={range} />
    </Head>
  );
  if ("problem" in answer)
    return (
      <>
        {head}
        <RecallAway problem={answer.problem} retry={`${HERE}?days=${range}`} />
      </>
    );
  const [s, list] = answer.data;
  const total = sum(s.byDay);
  const sold = sum(PASS_DAYS.map((d) => s.byPass[d].sold));
  const most = Math.max(1, ...PASS_DAYS.map((d) => s.byPass[d].kobo));
  const opens = can(admin.role, "recall.open");
  const last = <span className="ad-muted">Last {RANGE_LABEL[range]}</span>;
  const filtered = Boolean(q.q || q.status || q.pass);
  return (
    <>
      {head}
      {!s.selling && (
        <p className="adr-alert" role="status">
          <b>Passes are not on sale.</b> Everyone uses Recall without one until you switch on Selling passes in Plans
          &amp; features.
        </p>
      )}
      <Kpis
        cards={[
          { label: "Income", value: formatNaira(total), note: <Change now={total} before={s.before} range={range} /> },
          { label: "Passes sold", value: count(sold), note: `In the last ${RANGE_LABEL[range]}` },
          {
            label: "People who paid",
            value: count(s.buyers),
            note: s.buyers ? `${formatNaira(Math.round(total / s.buyers))} each` : "Nobody in this period",
          },
          { label: "Active passes", value: count(s.activePasses), note: "People with a pass right now" },
        ]}
      />
      <div className="adr-two">
        <Panel title="Income over time" side={last}>
          <div className="adr-pad">
            <BarChart
              title="Income"
              byDay={s.byDay}
              today={s.today}
              unit="naira"
              empty="Your first sale will show here."
            />
          </div>
        </Panel>
        <Panel title="Which passes sell" side={last}>
          <ul className="adr-tasks">
            {PASS_DAYS.map((d) => (
              <li key={d}>
                <span>
                  <b>{passName(d)}</b>
                  <b>{formatNaira(s.byPass[d].kobo)}</b>
                </span>
                <i aria-hidden="true">
                  <u style={{ width: `${(s.byPass[d].kobo / most) * 100}%` }} />
                </i>
                <small>{s.byPass[d].sold} sold</small>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <h2 className="adr-h2">Payments</h2>
      <form className="ad-filters" method="get" role="search" aria-label="Filter Recall payments">
        <input type="hidden" name="days" value={range} />
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={q.q}
            placeholder={opens ? "Name, email, receipt or reference" : "Name, receipt or reference"}
          />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Status</span>
          <select className="ad-select" name="status" defaultValue={q.status ?? ""}>
            <option value="">Any status</option>
            <option value="paid">Paid</option>
            <option value="pending">No answer yet</option>
            <option value="review">Needs a check</option>
            <option value="failed">Not completed</option>
          </select>
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Pass</span>
          <select className="ad-select" name="pass" defaultValue={q.pass ?? ""}>
            <option value="">Any pass</option>
            {PASS_DAYS.map((d) => (
              <option key={d} value={d}>
                {passName(d)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {filtered && (
          <Link href={`${HERE}?days=${range}`} className="ad-more">
            Clear
          </Link>
        )}
      </form>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Paid by</th>
              <th scope="col">Pass</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
              <th scope="col">Started</th>
              <th scope="col">
                <span className="sp-visually-hidden">Check</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((p) => {
              const name = p.person ? p.person.name || (opens ? p.person.email : "Name not known") : "Closed account";
              return (
                <tr key={p.reference}>
                  <td data-label="Paid by">
                    {opens && p.person ? (
                      <Link href={`/admin/recall/people/${p.person.id}`} className="ad-name">
                        {name}
                      </Link>
                    ) : (
                      <b>{name}</b>
                    )}
                    {opens && p.person?.name && <small>{p.person.email}</small>}
                    <small className="ad-ref">{[p.receiptNo, p.reference].filter(Boolean).join(", ")}</small>
                  </td>
                  <td data-label="Pass">{passName(p.days)}</td>
                  <td data-label="Amount">{formatNaira(p.amountKobo)}</td>
                  <td data-label="Status">
                    <PaymentTag status={p.status} />
                  </td>
                  <td data-label="Started">
                    <LocalTime iso={p.createdAt} format="datetime" />
                  </td>
                  <td className="ad-row-action">
                    {(p.status === "pending" || p.status === "failed") && can(admin.role, "payments.check") && (
                      <ActionButton
                        label="Check"
                        pendingLabel="Checking…"
                        action={checkPassAction}
                        args={[p.reference]}
                        ariaLabel={`Check the payment from ${name} with Paystack`}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
            {list.items.length === 0 && (
              <tr>
                <td colSpan={6} className="ad-empty-cell">
                  {filtered ? "No payment matches those filters." : "Nobody has started a payment yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath={HERE}
        params={{ days: String(range), q: q.q, status: q.status, pass: q.pass && String(q.pass) }}
        page={list.page - 1}
        pages={list.totalPages}
        total={list.total}
        noun={list.total === 1 ? "payment" : "payments"}
      />
    </>
  );
}
