import { Bell, ClipboardList, Mail, Users } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { FilterBar } from "@/components/recruit/FilterBar";
import { MarkAllRead } from "@/components/recruit/MarkAllRead";
import { noticesFor, type Notice } from "@/lib/hiring";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Notifications" };

const ICON = { assessments: ClipboardList, messages: Mail, people: Users } as const;
const TONE: Record<Notice["kind"], string> = { now: "tone-now", soon: "tone-soon", info: "tone-info" };
const WORD: Record<Notice["kind"], string> = { now: "Needs you", soon: "Due soon", info: "For information" };

type Props = { searchParams: Promise<{ f?: string; s?: string; sort?: string; page?: string }> };

/** What changed, newest first. Red ones need the recruiter; the read mark is the only thing stored. */
export default async function Notifications({ searchParams }: Props) {
  const sp = await searchParams;
  const { recruiter } = await getRecruitContext();
  const { list, unread } = await noticesFor(recruiter);
  const q = (sp.s ?? "").trim().toLowerCase();
  const shown = list
    .filter((n) => (sp.f === "now" ? n.kind === "now" : sp.f ? n.group === sp.f : true))
    .filter((n) => !q || `${n.title} ${n.sub}`.toLowerCase().includes(q))
    .sort((a, b) => (sp.sort === "oldest" ? a.at.localeCompare(b.at) : 0));
  const view = paginate(shown, Math.max(1, Number.parseInt(sp.page ?? "", 10) || 1), 25);
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Notifications</h1>
          <p>
            Everything that changed, newest first. {unread ? `${unread} unread.` : "You are up to date."} The red ones
            need you.
          </p>
        </div>
        <MarkAllRead disabled={unread === 0} />
      </div>
      <FilterBar
        segments={[
          { value: "", label: "All", count: list.length },
          { value: "now", label: "Needs you", count: list.filter((n) => n.kind === "now").length, urgent: true },
          { value: "assessments", label: "Assessments", count: list.filter((n) => n.group === "assessments").length },
          { value: "messages", label: "Messages", count: list.filter((n) => n.group === "messages").length },
          { value: "people", label: "People", count: list.filter((n) => n.group === "people").length },
        ]}
        searchPlaceholder="Search notifications"
        sorts={[
          { value: "", label: "Newest" },
          { value: "oldest", label: "Oldest" },
        ]}
      />
      <section className="hr-card" aria-label="Notifications">
        {view.items.length === 0 ? (
          <div className="ft-empty-role">
            <Bell size={36} strokeWidth={1.5} aria-hidden="true" />
            <b>{list.length ? "Nothing matches that filter" : "No notifications yet"}</b>
            <p>Replies, submissions and deadlines appear here as they happen.</p>
          </div>
        ) : (
          <ul className="nt-list">
            {view.items.map((n) => {
              const Icon = ICON[n.group];
              return (
                <li key={n.key} className={n.unread ? "nt-unread" : undefined}>
                  <i className="nt-dot" aria-label={n.unread ? "Unread" : undefined} />
                  <span className={`nt-ic ${TONE[n.kind]}`} aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <b>{n.title}</b>
                    <small>{n.sub}</small>
                  </span>
                  <span className={`hr-st ${TONE[n.kind]} hr-hide-sm`}>{WORD[n.kind]}</span>
                  <span className="hr-fine hr-hide-sm">
                    <LocalTime iso={n.at} format="datetime" />
                  </span>
                  <Link href={n.href} className="sp-btn sp-btn--ghost hr-sm">
                    {n.action}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {view.pages > 1 && (
          <nav className="rc-pager" aria-label="Pages">
            {view.page > 1 && <Link href={`/recruit/notifications?page=${view.page - 1}`}>Previous</Link>}
            <span>
              {view.from}–{view.to} of {view.total}
            </span>
            {view.page < view.pages && <Link href={`/recruit/notifications?page=${view.page + 1}`}>Next</Link>}
          </nav>
        )}
      </section>
      <p className="hr-fine">
        Email alerts for replies, submissions and closing dates are on the way. For now they appear here and on Home.
      </p>
    </main>
  );
}
