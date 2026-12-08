import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { CopyLink } from "./CopyLink";
import type { InsightsData } from "./Insights";

/** Phones only: the CV one tap away, then the few things that are waiting on the owner. */
export function CvQuickCard({ data }: { data: InsightsData }) {
  const needs = [
    ...(data.enquiries.unread
      ? [
          {
            href: "/dashboard/leads",
            tone: "bad",
            title: `${data.enquiries.unread} unread ${data.enquiries.unread === 1 ? "enquiry" : "enquiries"}`,
            note: "Open your inbox",
          },
        ]
      : []),
    ...data.strength.items
      .filter((i) => !i.done)
      .slice(0, 2)
      .map((i) => ({ href: i.href, tone: "todo", title: i.label, note: "Makes your page stronger" })),
  ];
  return (
    <div className="qk">
      <h1 className="qk-hello">Welcome back, {data.firstName}</h1>
      <section className="qk-card" aria-labelledby="qk-cv">
        <div className="qk-top">
          <span className="qk-doc" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <div>
            <h2 id="qk-cv">Your CV</h2>
            <p>{data.cv.layout} layout</p>
            <p>
              {data.cv.downloads} {data.cv.downloads === 1 ? "download" : "downloads"} so far
            </p>
          </div>
        </div>
        <div className="qk-actions">
          <a href="/api/cv/preview" download className="qk-btn qk-btn--solid">
            Download PDF
          </a>
          <Link href="/dashboard/cv" className="qk-btn">
            Edit
          </Link>
          <Link href="/dashboard/tailor" className="qk-btn">
            Tailor to a job
          </Link>
          {data.live ? (
            <CopyLink url={data.pageUrl} className="qk-btn" />
          ) : (
            <Link href="/dashboard/setup?step=publish" className="qk-btn">
              Publish page
            </Link>
          )}
        </div>
      </section>

      {needs.length > 0 && (
        <section aria-labelledby="qk-needs">
          <h2 id="qk-needs" className="qk-h">
            Needs you
          </h2>
          <ul className="qk-list">
            {needs.map((n) => (
              <li key={n.title}>
                <Link href={n.href} className="qk-row">
                  <span className={`qk-dot qk-dot--${n.tone}`} aria-hidden="true" />
                  <span>
                    <b>{n.title}</b>
                    <small>{n.note}</small>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.live && (
        <p className="qk-live">
          <span className="qk-dot qk-dot--done" aria-hidden="true" />
          <span>/{data.slug} is live</span>
          <Link href={`/${data.slug}`} target="_blank" rel="noopener">
            View
          </Link>
        </p>
      )}
    </div>
  );
}
