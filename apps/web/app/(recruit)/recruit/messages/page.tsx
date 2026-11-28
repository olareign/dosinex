import Link from "next/link";
import { Mail } from "lucide-react";
import { LocalTime } from "@/components/cms/LocalTime";
import { Avatar } from "@/components/recruit/Avatar";
import { STAGE_LABEL } from "@/content/assessments";
import { messagesFor } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Messages" };

/** Every message the recruiter has sent, newest first, with whether the person has answered. */
export default async function Messages() {
  const { recruiter } = await getRecruitContext();
  const rows = await messagesFor(recruiter);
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
      {rows.length === 0 ? (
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
    </main>
  );
}
