import { can, countDue, formatNaira } from "@dosinex/shared";
import Link from "next/link";
import { markReferralPaidAction } from "@/app/(platform)/admin/plans-actions";
import { ActionButton } from "@/components/admin/ActionButton";
import { Pager } from "@/components/admin/Pager";
import { ReferralSettingsForm } from "@/components/admin/ReferralSettingsForm";
import { PAGE_SIZE, referralsQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { db } from "@/lib/db";
import { platformSettings, referrals } from "@/lib/store";

export const metadata = { title: "Referrals" };

export default async function AdminReferrals({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { role } = await requireAdmin("referrals.view");
  const query = referralsQuery(await searchParams);
  await countDue(db(), new Date());
  const [{ settings, version }, totals, { rows, total }] = await Promise.all([
    platformSettings().read(),
    referrals().totals(),
    referrals().referrers({ ...query, page: query.page + 1, pageSize: PAGE_SIZE }),
  ]);
  const filtered = Boolean(query.q || query.owedOnly);
  const kpis = [
    { value: totals.joined, label: "People referred" },
    { value: totals.counted, label: "Counted" },
    { value: formatNaira(totals.owedKobo), label: "To send", tone: totals.owedKobo > 0 ? "amber" : undefined },
    { value: formatNaira(totals.paidKobo), label: "Sent so far", tone: totals.paidKobo > 0 ? "green" : undefined },
  ];

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Referrals</h1>
          <p>
            {settings.referrals.enabled
              ? "Referrals are on. People can share a code and earn a reward."
              : "Referrals are off. Nobody sees anything about them."}
          </p>
        </div>
      </header>

      <ul className="ad-kpis ad-ref-kpis">
        {kpis.map((k) => (
          <li key={k.label} className={k.tone && `ad-kpi--${k.tone}`}>
            <div className="ad-kpi">
              <span>{k.label}</span>
              <b>{k.value}</b>
            </div>
          </li>
        ))}
      </ul>

      {can(role, "plans.manage") && <ReferralSettingsForm key={version} saved={settings} version={version} />}

      <form className="ad-filters" method="get" role="search" aria-label="Filter referrers">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input className="sp-input" type="search" name="q" defaultValue={query.q} placeholder="Name or code" />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Show</span>
          <select className="ad-select" name="owed" defaultValue={query.owedOnly ? "1" : ""}>
            <option value="">Everyone</option>
            <option value="1">Owed money</option>
          </select>
        </label>
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {filtered && (
          <Link href="/admin/referrals" className="ad-more">
            Clear
          </Link>
        )}
      </form>

      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Referrer</th>
              <th scope="col">Joined</th>
              <th scope="col">Counted</th>
              <th scope="col">To send</th>
              <th scope="col">Sent</th>
              <th scope="col">
                <span className="sp-visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.email}>
                <td data-label="Referrer">
                  {r.slug && can(role, "users.open") ? (
                    <Link href={`/admin/users/${r.slug}`}>{r.name}</Link>
                  ) : (
                    <b>{r.name}</b>
                  )}
                  {can(role, "users.open") && <small>{r.email}</small>}
                  {r.code && <small className="ad-ref">{r.code}</small>}
                </td>
                <td data-label="Joined">{r.joined}</td>
                <td data-label="Counted">{r.counted}</td>
                <td data-label="To send">{r.owedKobo ? <b>{formatNaira(r.owedKobo)}</b> : "Nothing"}</td>
                <td data-label="Sent">
                  {formatNaira(r.paidKobo)}
                  {r.otherRewards > 0 && (
                    <small>
                      and {r.otherRewards} plan {r.otherRewards === 1 ? "reward" : "rewards"}
                    </small>
                  )}
                </td>
                <td className="ad-row-action">
                  {r.owedKobo > 0 && can(role, "referrals.pay") && (
                    <ActionButton
                      label="Mark as paid"
                      pendingLabel="Saving…"
                      action={markReferralPaidAction}
                      args={[r.email, r.owedKobo]}
                      askCode
                      confirm={{
                        title: `Mark ${formatNaira(r.owedKobo)} as paid?`,
                        body: `Only do this after you have sent the money to ${r.name}. Dosinex does not move any money, and this can't be undone.`,
                        confirmLabel: "Mark as paid",
                      }}
                      ariaLabel={`Mark the reward for ${r.name} as paid`}
                    />
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="ad-empty-cell">
                  {filtered ? "No referrer matches those filters." : "Nobody has referred anyone yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager
        basePath="/admin/referrals"
        params={{ q: query.q || undefined, owed: query.owedOnly ? "1" : undefined }}
        page={query.page}
        pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        noun="referrers"
      />
    </>
  );
}
