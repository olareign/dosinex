import { Mail } from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { Avatar } from "@/components/recruit/Avatar";
import { FilterBar } from "@/components/recruit/FilterBar";
import { MarkReplied } from "@/components/recruit/MarkReplied";
import { messagesFor } from "@/lib/hiring";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Messages" };

type Props = { searchParams: Promise<{ f?: string; s?: string; sort?: string; page?: string; role?: string }> };

/** An inbox of what the recruiter sent. Follow-ups that are due come first and are red; replies are marked here. */
export default async function Messages({ searchParams }: Props) {
  const sp = await searchParams;
  const { recruiter } = await getRecruitContext();
  const now = new Date();
  const all = await messagesFor(recruiter, now);
  const state = (m: (typeof all)[number]) => (m.replied ? "replied" : m.quiet ? "due" : "waiting");
  const q = (sp.s ?? "").trim().toLowerCase();
  const rows = all
    .filter((m) => !sp.f || state(m) === sp.f)
    .filter((m) => !q || `${m.name} ${m.message}`.toLowerCase().includes(q))
    .sort((a, b) =>
      sp.sort === "name"
        ? a.name.localeCompare(b.name)
        : sp.sort === "oldest"
          ? a.createdAt.localeCompare(b.createdAt)
          : Number(b.quiet && !b.replied) - Number(a.quiet && !a.replied) || b.createdAt.localeCompare(a.createdAt),
    );
  const view = paginate(rows, Math.max(1, Number.parseInt(sp.page ?? "", 10) || 1), 20);
  const n = (s: string) => all.filter((m) => state(m) === s).length;
  const daysAgo = (iso: string) => Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000));

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Messages</h1>
          <p>Replies reach your own email. Mark them here so Home and the pipeline stay right.</p>
        </div>
        <Link href="/recruit/find" className="sp-btn sp-btn--primary">
          Find talent
        </Link>
      </div>
      {all.length === 0 ? (
        <section className="hr-card ft-empty-role">
          <Mail size={40} strokeWidth={1.5} aria-hidden="true" />
          <b>No messages sent yet</b>
          <p>Open someone from Find talent and press Message. The assistant can write a first draft for you to edit.</p>
          <Link href="/recruit/find" className="sp-btn sp-btn--primary">
            Find talent
          </Link>
        </section>
      ) : (
        <>
          <FilterBar
            segments={[
              { value: "", label: "All", count: all.length },
              { value: "due", label: "Follow-up due", count: n("due"), urgent: true },
              { value: "waiting", label: "Waiting on them", count: n("waiting") },
              { value: "replied", label: "Replied", count: n("replied") },
            ]}
            searchPlaceholder="Search name or words"
            sorts={[
              { value: "", label: "Needs me first" },
              { value: "oldest", label: "Oldest first" },
              { value: "name", label: "Name" },
            ]}
          />
          <section className="hr-card" aria-label="Sent messages">
            <ul className="msg-list">
              {view.items.map((m) => {
                const st = state(m);
                return (
                  <li key={`${m.slug}-${m.createdAt}`} className={st === "due" ? "msg-due" : undefined}>
                    <Avatar name={m.name} />
                    <span style={{ minWidth: 0 }}>
                      <b>{m.name}</b>{" "}
                      <span className="hr-fine">
                        · {m.inRoles[0]?.title ?? "No role"} · <LocalTime iso={m.createdAt} format="date" />
                      </span>
                      <span className="msg-body">{m.message}</span>
                    </span>
                    <span
                      className={`hr-st ${st === "due" ? "tone-now" : st === "replied" ? "tone-done" : "tone-wait"}`}
                    >
                      {st === "due"
                        ? `Follow-up due · ${daysAgo(m.createdAt)} days`
                        : st === "replied"
                          ? "Replied"
                          : "Waiting on them"}
                    </span>
                    <span className="msg-acts">
                      {st === "due" && m.available && (
                        <Link
                          href={`/recruit/find?p=${m.slug}&compose=1#message`}
                          className="sp-btn sp-btn--primary hr-sm"
                        >
                          Draft follow-up
                        </Link>
                      )}
                      {st !== "replied" && <MarkReplied slug={m.slug} name={m.name} />}
                      {st === "replied" && m.inRoles[0] && (
                        <Link href={`/recruit/roles/${m.inRoles[0].roleId}`} className="sp-btn sp-btn--ghost hr-sm">
                          Open in role
                        </Link>
                      )}
                    </span>
                  </li>
                );
              })}
              {view.items.length === 0 && <li className="hr-muted">Nothing matches that filter.</li>}
            </ul>
            {view.pages > 1 && (
              <nav className="rc-pager" aria-label="Pages">
                {view.page > 1 && <Link href={`/recruit/messages?page=${view.page - 1}`}>Previous</Link>}
                <span>
                  {view.from}–{view.to} of {view.total}
                </span>
                {view.page < view.pages && <Link href={`/recruit/messages?page=${view.page + 1}`}>Next</Link>}
              </nav>
            )}
          </section>
          <div className="hr-legend" aria-label="What the colours mean">
            <span className="hr-st tone-now">Needs you now</span>
            <span className="hr-st tone-soon">Due soon</span>
            <span className="hr-st tone-wait">Waiting on them</span>
            <span className="hr-st tone-done">Done</span>
            <span>Colour always comes with words.</span>
          </div>
        </>
      )}
    </main>
  );
}
