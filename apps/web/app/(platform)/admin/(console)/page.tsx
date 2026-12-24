import { ADMIN_ROLE_LABELS, ADMIN_ROLE_NOTES, can, formatNaira, type AdminRole } from "@dosinex/shared";
import { DEVICE_LABEL, DEVICES } from "@dosinex/recall/install";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/admin/Avatar";
import { Chip, PlanTag } from "@/components/admin/badges";
import { Meta } from "@/components/admin/Meta";
import { ADMIN_NAV } from "@/components/admin/nav";
import { LocalTime } from "@/components/cms/LocalTime";
import {
  changeWords,
  getDashboard,
  teamStatus,
  type Attention,
  type Dashboard,
  type Tone,
  type Trend,
} from "@/lib/admin-dashboard";
import { requireAdmin } from "@/lib/admin-session";

const n = (value: number) => value.toLocaleString("en");

type Kpi = { label: string; value: string; note: string; tone?: Tone; href?: string };

function kpis(d: Dashboard, role: AdminRole): Kpi[] {
  const cards: Kpi[] = [
    { label: "Users", value: n(d.counts.users), note: `${n(d.counts.pro)} on Pro`, href: "/admin/users" },
  ];
  if (d.payments) {
    const checks = d.payments.review.length;
    cards.push(
      {
        label: "Paid this month",
        value: formatNaira(d.payments.month.paid),
        note: "Received",
        tone: "green",
      },
      {
        label: "Payments to check",
        value: n(checks),
        note: checks ? "Needs you now" : "All clear",
        tone: checks ? "red" : "green",
      },
    );
  }
  if (d.team) {
    const now = new Date();
    const people = d.team.filter((a) => a.status !== "disabled");
    // The same people the menu counts: invited, or in without an authenticator app yet.
    const waiting = people.filter((a) => !a.twoStep).length;
    cards.push({
      label: "Admins",
      value: n(people.length),
      note: waiting ? `${n(waiting)} still setting up` : "All set up",
      tone: people.some((a) => teamStatus(a, now).tone === "red") ? "red" : waiting ? "amber" : "blue",
      href: "/admin/team",
    });
  } else {
    cards.push({
      label: "Published pages",
      value: n(d.counts.live),
      note: "On the public site",
      tone: "blue",
      href: "/admin/users?status=live",
    });
  }
  if (!d.payments)
    cards.push({
      label: "Suspended pages",
      value: n(d.counts.suspended),
      note: d.counts.suspended ? "Taken off the public site" : "None",
      tone: "grey",
      href: can(role, "users.view") ? "/admin/users?status=suspended" : undefined,
    });
  return cards;
}

export default async function AdminOverview() {
  const admin = await requireAdmin();
  const d = await getDashboard(admin);
  const cards = kpis(d, admin.role);
  const opens = can(admin.role, "users.open");
  return (
    <>
      <ul className="ad-kpis" style={{ "--n": cards.length } as React.CSSProperties}>
        {cards.map((k) => (
          <li key={k.label} className={k.tone && `ad-kpi--${k.tone}`}>
            <Maybe href={k.href} className="ad-kpi">
              <span>{k.label}</span>
              <b>{k.value}</b>
              <small>{k.note}</small>
            </Maybe>
          </li>
        ))}
      </ul>

      <div className="ad-cols">
        <div className="ad-col ad-col--main">
          <NeedsYou items={d.attention} />
          <div className={d.payments ? "ad-duo" : undefined}>
            <Panel title="Newest users" more={{ href: "/admin/users", label: "View all" }}>
              {d.newest.length === 0 && <p className="ad-empty">Nobody has signed up yet.</p>}
              {d.newest.map((u) => (
                <Maybe key={u.slug} href={opens ? `/admin/users/${u.slug}` : undefined} className="ad-line">
                  <Avatar name={u.name} small />
                  <span className="ad-line-text">
                    <b>{u.name}</b>
                    <small>
                      Joined <LocalTime iso={u.createdAt} format="date" />
                    </small>
                  </span>
                  <PlanTag plan={u.plan} />
                </Maybe>
              ))}
            </Panel>
            {d.payments && <Money month={d.payments.month} />}
          </div>
        </div>
        <div className="ad-col">
          {d.team && (
            <Panel title="Admin team" more={{ href: "/admin/team?invite=1", label: "Invite" }}>
              {d.team.slice(0, 4).map((a) => {
                const s = teamStatus(a, new Date());
                return (
                  <Link key={a.id} href="/admin/team" className="ad-line">
                    <Avatar name={a.name} />
                    <span className="ad-line-text">
                      <b>{a.name}</b>
                      <small>{ADMIN_ROLE_LABELS[a.role]}</small>
                    </span>
                    <Chip tone={s.tone}>{s.label}</Chip>
                  </Link>
                );
              })}
            </Panel>
          )}
          {d.app && (
            <Panel
              title="People with the app"
              side={
                <Chip tone={d.app.inviting ? "green" : "grey"}>
                  {d.app.inviting ? "Invitation on" : "Invitation off"}
                </Chip>
              }
              more={can(admin.role, "plans.manage") ? { href: "/admin/plans", label: "Change" } : undefined}
            >
              {DEVICES.map((device) => (
                <div key={device} className="ad-line">
                  <span className="ad-line-text">
                    <b>{DEVICE_LABEL[device]}</b>
                  </span>
                  <b>{n(d.app!.count[device])}</b>
                </div>
              ))}
              <div className="ad-line">
                <span className="ad-line-text">
                  <small>New in the last 7 days</small>
                </span>
                <b>{n(d.app.count.week)}</b>
              </div>
            </Panel>
          )}
          {d.history ? (
            <Panel title="Latest admin changes" more={{ href: "/admin/history", label: "View all" }}>
              {d.history.length === 0 && <p className="ad-empty">No changes yet.</p>}
              {d.history.map((h) => (
                <div key={h.id} className="ad-line">
                  <span className="ad-line-text">
                    <b>{h.detail}</b>
                    <small>
                      <Meta items={[h.adminName, <LocalTime key="at" iso={h.at} format="datetime" />]} />
                    </small>
                  </span>
                </div>
              ))}
            </Panel>
          ) : (
            <YourAccess role={admin.role} />
          )}
        </div>
      </div>
      {d.trends && <Week trends={d.trends} />}
    </>
  );
}

function Maybe({ href, className, children }: { href?: string; className: string; children: ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

function Panel({
  title,
  more,
  side,
  children,
}: {
  title: string;
  more?: { href: string; label: string };
  side?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ad-card ad-panel" aria-label={title}>
      <header>
        <h2>{title}</h2>
        {side}
        {more && (
          <Link href={more.href} className="ad-more" aria-label={`${more.label}: ${title}`}>
            {more.label}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

function NeedsYou({ items }: { items: Attention[] }) {
  const red = items.some((i) => i.tone === "red");
  return (
    <Panel
      title="Needs your attention"
      side={
        <Chip tone={items.length ? (red ? "red" : "amber") : "green"}>
          {items.length ? `${items.length} open` : "All clear"}
        </Chip>
      }
    >
      {items.length === 0 && <p className="ad-empty">You’re all caught up.</p>}
      {items.slice(0, 6).map((i) => (
        <Maybe key={i.id} href={i.href} className="ad-line">
          <span className="ad-line-text">
            <b>{i.title}</b>
            <small>{i.note}</small>
          </span>
          <span className="ad-line-kind">{i.kind}</span>
          <Chip tone={i.tone}>{i.label}</Chip>
        </Maybe>
      ))}
    </Panel>
  );
}

function Money({ month }: { month: NonNullable<Dashboard["payments"]>["month"] }) {
  const parts = [
    { label: "Paid", value: month.paid, tone: "green" },
    { label: "Needs a check", value: month.check, tone: "red" },
    { label: "Not completed", value: month.notCompleted, tone: "grey" },
  ];
  const total = parts.reduce((a, p) => a + p.value, 0);
  const arcs = parts.map((p, i) => ({
    ...p,
    share: total ? (100 * p.value) / total : 0,
    offset: total ? (100 * parts.slice(0, i).reduce((a, q) => a + q.value, 0)) / total : 0,
  }));
  return (
    <Panel title="Payments" side={<span className="ad-muted">This month</span>}>
      <div className="ad-money">
        <div className="ad-donut">
          <svg viewBox="0 0 42 42" aria-hidden="true">
            <circle cx="21" cy="21" r="17" className="ad-ring" />
            {arcs
              .filter((a) => a.value > 0)
              .map((a) => (
                <circle
                  key={a.label}
                  cx="21"
                  cy="21"
                  r="17"
                  pathLength={100}
                  className={`ad-arc ad-arc--${a.tone}`}
                  strokeDasharray={`${a.share === 100 ? 100 : Math.max(1, a.share - 1.5)} 100`}
                  strokeDashoffset={-a.offset}
                />
              ))}
          </svg>
          <span>
            <b>{formatNaira(month.paid)}</b>
            <small>received</small>
          </span>
        </div>
        <dl>
          {parts.map((p) => (
            <div key={p.label}>
              <dt>
                <i className={`ad-dot ad-dot--${p.tone}`} aria-hidden="true" />
                {p.label}
              </dt>
              <dd>{formatNaira(p.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}

function YourAccess({ role }: { role: AdminRole }) {
  return (
    <section className="ad-card ad-access">
      <h2>Your access: {ADMIN_ROLE_LABELS[role]}</h2>
      <p>{ADMIN_ROLE_NOTES[role]}</p>
      <ul>
        {ADMIN_NAV.filter((i) => i.needs && can(role, i.needs)).map((i) => (
          <li key={i.href}>
            <Link href={i.href}>
              <i.icon size={18} strokeWidth={1.75} aria-hidden="true" />
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
      <p>Need more? Ask an Owner to change your role.</p>
    </section>
  );
}

function Week({ trends }: { trends: Trend[] }) {
  return (
    <Panel title="Last 7 days" side={<span className="ad-muted">Compared with the week before</span>}>
      <div className="ad-week">
        {trends.map((t) => {
          const change = changeWords(t);
          const top = Math.max(1, ...t.days);
          const line = t.days.map((v, x) => `${x * 20} ${(36 - (30 * v) / top).toFixed(1)}`).join("L");
          return (
            <div key={t.label}>
              <span className="ad-muted">{t.label}</span>
              <span className="ad-week-sum">
                <b>{n(t.total)}</b>
                <span className={`ad-text--${change.tone}`}>{change.text}</span>
              </span>
              <svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true" className="ad-spark">
                <path d={`M${line}L120 40L0 40Z`} className="ad-spark-fill" />
                <path d={`M${line}`} className="ad-spark-line" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
