import { MyPaymentsQuery, type Page, type PassPayment } from "@dosinex/recall";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Pager } from "@/components/pager";
import { PaymentRows } from "@/components/payment";
import { PAYMENT } from "@/lib/payment";
import { load } from "@/lib/session";

export const metadata: Metadata = { title: "Payments" };

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { search, status, sort, page } = MyPaymentsQuery.parse(await searchParams);
  const query = { search, status, sort: sort === "newest" ? undefined : sort };
  const params = new URLSearchParams({ search, sort, page: String(page), ...(status && { status }) });
  const list = await load<Page<PassPayment>>(`/v1/plan/payments?${params}`);
  const filtered = !!(search || status);
  return (
    <>
      <div className="head">
        <p className="small">
          <Link href="/plan">Back to My pass</Link>
        </p>
        <h1>Payments</h1>
        <p className="mut">Every payment you started, and where it is now. Open one to see its receipt.</p>
      </div>
      <section className="card stack" aria-label="Your payments">
        <form className="payfilter" action="/plan/payments" role="search" aria-label="Filter payments">
          <input
            className="input"
            type="search"
            name="search"
            defaultValue={search}
            maxLength={100}
            placeholder="Pass, receipt or reference"
            aria-label="Search payments"
          />
          <select className="input" name="status" defaultValue={status ?? ""} aria-label="Status">
            <option value="">Every status</option>
            {Object.entries(PAYMENT).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select className="input" name="sort" defaultValue={sort} aria-label="Sort">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest amount</option>
          </select>
          <button className="btn" type="submit">
            <Search size={17} aria-hidden /> Search
          </button>
        </form>
        {list.items.length ? (
          <PaymentRows payments={list.items} />
        ) : (
          <div className="stack tight">
            <h2>{filtered ? "Nothing matches" : "No payments yet"}</h2>
            <p className="mut">
              {filtered ? "Try another word or status." : "When you buy a pass, the payment and its receipt show here."}
            </p>
            <div className="btns">
              <Link className="btn" href={filtered ? "/plan/payments" : "/plan"}>
                {filtered ? "Clear the search" : "See passes"}
              </Link>
            </div>
          </div>
        )}
        <Pager path="/plan/payments" query={query} {...list} />
      </section>
    </>
  );
}
