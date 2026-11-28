import Link from "next/link";
import { Mail } from "lucide-react";
import { LocalTime } from "@/components/cms/LocalTime";
import { Avatar } from "@/components/recruit/Avatar";
import { STAGE_LABEL } from "@/content/assessments";
import { messagesFor } from "@/lib/hiring";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Messages" };

/** Every message the recruiter has sent, newest first, with whether the person has answered. */
export default async function Messages({ searchParams }: { searchParams: Promise<{ page?: string; s?: string }> }) {
  const sp = await searchParams;
  const { recruiter } = await getRecruitContext();
  const all = await messagesFor(recruiter);
  const q = (sp.s ?? "").trim().toLowerCase();
  const found = q ? all.filter((m) => `${m.name} ${m.message}`.toLowerCase().includes(q)) : all;
  const view = paginate(found, Math.max(1, Number.parseInt(sp.page ?? "", 10) || 1), 20);
  const rows = view.items;
  const href = (page: number) =>
    `/recruit/messages?${new URLSearchParams({ ...(q ? { s: sp.s ?? "" } : {}), page: String(page) })}`;
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Messages</h1>
          <p>
            What you have sent. Replies reach your own email, so mark someone as Replied on their role when they answer.
          </p>
        </div>
        <Link href="/recruit/find" className="sp-btn sp-btn--primary">
          Find talent
        </Link>
      </div>
      {all.length > 0 && (
        <form method="get" action="/recruit/messages" className="hr-tools" role="search">
          <label>
            <span>Search</span>
            <input
              type="search"
              name="s"
              defaultValue={sp.s ?? ""}
              placeholder="Name or words in the message"
              maxLength={100}
            />
          </label>
          <button type="submit" className="sp-btn sp-btn--ghost">
            Search
          </button>
        </form>
      )}
      {all.length > 0 && rows.length === 0 ? (
        <p className="hr-muted">No message matches “{sp.s}”.</p>
      ) : rows.length === 0 ? (
        <section className="hr-card tl-empty-role">
          <Mail size={40} strokeWidth={1.5} aria-hidden="true" />
          <b>No messages sent yet</b>
          <p>
            Open someone from Find talent and press Draft message. The assistant can write a first draft for you to
            edit.
          </p>
          <Link href="/recruit/find" className="sp-btn sp-btn--primary">
            Find talent
          </Link>
        </section>
      ) : (
        <section className="hr-card" aria-label="Sent messages">
          <ul className="hr-todo">
            {rows.map((m) => {
              const quiet = m.quiet;
              return (
                <li key={`${m.slug}-${m.createdAt}`} className="msg-row">
                  <Avatar name={m.name} />
                  <span style={{ minWidth: 0 }}>
                    <b>{m.name}</b>
                    <small>
                      {m.headline ? `${m.headline} · ` : ""}
                      <LocalTime iso={m.createdAt} format="datetime" />
                    </small>
                    <small className="msg-body">{m.message}</small>
                  </span>
                  <span className={`hr-st hr-st--${m.replied ? "replied" : quiet ? "offer" : "contacted"} hr-hide-sm`}>
                    {m.replied ? "Replied" : quiet ? "Follow-up due" : "Waiting"}
                  </span>
                  {m.available ? (
                    <Link href={`/recruit/find?p=${m.slug}`} className="sp-btn sp-btn--ghost hr-sm">
                      {quiet ? "Draft follow-up" : "Open"}
                    </Link>
                  ) : (
                    <span className="hr-fine">{STAGE_LABEL[m.inRoles[0]?.stage ?? "saved"]}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {view.pages > 1 && (
        <nav className="rc-pager" aria-label="Pages">
          {view.page > 1 && <Link href={href(view.page - 1)}>Previous</Link>}
          <span>
            {view.from}–{view.to} of {view.total}
          </span>
          {view.page < view.pages && <Link href={href(view.page + 1)}>Next</Link>}
        </nav>
      )}
    </main>
  );
}
