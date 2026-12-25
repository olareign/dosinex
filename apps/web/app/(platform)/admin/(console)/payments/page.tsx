import { can } from "@dosinex/shared";
import Link from "next/link";
import { ActionButton } from "@/components/admin/ActionButton";
import { PaymentTag } from "@/components/admin/badges";
import { Pager } from "@/components/admin/Pager";
import { checkPaymentAction } from "@/app/(platform)/admin/actions";
import { LocalTime } from "@/components/cms/LocalTime";
import { formatNaira, PRODUCT_IDS, PRODUCTS, receiptLabel } from "@/content/billing";
import { PAGE_SIZE, paymentsQuery, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { adminHiring } from "@/lib/store";

export const metadata = { title: "Payments" };

export default async function AdminPayments({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { role } = await requireAdmin("payments.view");
  const query = paymentsQuery(await searchParams);
  const { rows, total } = await adminHiring().payments({ ...query, pageSize: PAGE_SIZE });
  const filtered = Boolean(query.q || query.status || query.product);
  const seesContact = can(role, "users.open");

  return (
    <>
      <header className="ad-head">
        <div>
          <h1>Payments</h1>
          <p>Every checkout, newest first. Only Paystack can say that a payment was made.</p>
        </div>
      </header>

      <form className="ad-filters" method="get" role="search" aria-label="Filter payments">
        <label className="ad-field ad-field--grow">
          <span className="sp-visually-hidden">Search</span>
          <input
            className="sp-input"
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder="Name, receipt or payment reference"
          />
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Status</span>
          <select className="ad-select" name="status" defaultValue={query.status ?? ""}>
            <option value="">Any status</option>
            <option value="paid">Paid</option>
            <option value="pending">No answer yet</option>
            <option value="review">Needs a check</option>
            <option value="failed">Not completed</option>
          </select>
        </label>
        <label className="ad-field">
          <span className="sp-visually-hidden">Plan</span>
          <select className="ad-select" name="product" defaultValue={query.product ?? ""}>
            <option value="">Any plan</option>
            {PRODUCT_IDS.map((id) => (
              <option key={id} value={id}>
                {PRODUCTS[id].name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="sp-btn">
          Apply
        </button>
        {filtered && (
          <Link href="/admin/payments" className="ad-more">
            Clear
          </Link>
        )}
      </form>

      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th scope="col">Paid by</th>
              <th scope="col">Plan</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
              <th scope="col">Started</th>
              <th scope="col">
                <span className="sp-visually-hidden">Check</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const href =
                seesContact && p.slug
                  ? `/admin/users/${p.slug}`
                  : p.recruiterId && can(role, "recruiters.view")
                    ? `/admin/recruiters/${p.recruiterId}`
                    : null;
              return (
                <tr key={p.reference}>
                  <td data-label="Paid by">
                    {href ? (
                      <Link href={href} className="ad-name">
                        {p.name}
                      </Link>
                    ) : (
                      <b>{p.name}</b>
                    )}
                    {seesContact && <small>{p.email}</small>}
                    {p.receiptNo && <small>{receiptLabel(p.receiptNo)}</small>}
                    <small className="ad-ref">{p.reference}</small>
                  </td>
                  <td data-label="Plan">{PRODUCTS[p.product].name}</td>
                  <td data-label="Amount">{formatNaira(p.amountKobo)}</td>
                  <td data-label="Status">
                    <PaymentTag status={p.status} />
                  </td>
                  <td data-label="Started">
                    <LocalTime iso={p.createdAt} format="datetime" />
                  </td>
                  <td className="ad-row-action">
                    {p.status === "pending" && can(role, "payments.check") && (
                      <ActionButton
                        label="Check"
                        pendingLabel="Checking…"
                        action={checkPaymentAction}
                        args={[p.reference]}
                        ariaLabel={`Check the payment from ${p.name} with Paystack`}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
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
        basePath="/admin/payments"
        params={{ q: query.q, status: query.status, product: query.product }}
        page={query.page}
        pages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        noun="payments"
      />
    </>
  );
}
