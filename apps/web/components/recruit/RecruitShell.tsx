"use client";

import { RailFlyouts } from "@/components/ui/RailFlyouts";
import {
  Bell,
  Briefcase,
  ChevronDown,
  ClipboardList,
  CreditCard,
  FileClock,
  HelpCircle,
  Home,
  LogOut,
  Mail,
  Plus,
  Search,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/brand/Logo";
import { RailBackdrop, RailToggle, useRail } from "@/components/shell/Rail";
import { UserMenu } from "@/components/shell/UserMenu";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

type Role = { id: string; title: string; people: number };

export type SideCounts = { toMark: number; followUps: number; notices: number };

/** A red count: something here needs the recruiter now (the colour rule). Reads as words for screen readers. */
function Due({ n, label }: { n: number; label: string }) {
  return n > 0 ? (
    <span className="rs-due" aria-label={`${n} ${label}`}>
      {n}
    </span>
  ) : null;
}

/**
 * Left menu on a wide screen, an icon rail on a tablet, bottom tabs on a phone. Hiring first, then the workspace;
 * Settings and Log out sit at the bottom.
 */
export function RecruitSide({
  roles,
  counts,
  signOut,
}: {
  roles: Role[];
  counts: SideCounts;
  signOut: () => Promise<void>;
}) {
  const path = usePathname();
  const on = (href: string, exact = false) => (exact ? path === href : path === href || path.startsWith(`${href}/`));
  const inRoles = path.startsWith("/recruit/roles");
  const inAssess =
    path.startsWith("/recruit/assessments") ||
    path.startsWith("/recruit/review") ||
    path.startsWith("/recruit/templates");
  const cur = (v: boolean) => (v ? ("page" as const) : undefined);
  const rail = useRail();
  return (
    <>
      <aside
        className={`rs-side${rail.open ? " open" : ""}`}
        aria-label="Recruit menu"
        onPointerDown={rail.onPointerDown}
        id="rs-menu"
      >
        <RailToggle
          open={rail.open}
          onToggle={() => rail.setOpen((o) => !o)}
          toggleRef={rail.toggleRef}
          controls="rs-menu"
        />
        <RailFlyouts rail="#rs-menu" groups=".rs-group" expanded={rail.open} />
        <Link href="/recruit" className="rs-brand" aria-label="Dosinex recruit home">
          <Logo height={24} withMark />
          <span className="rs-tag">Recruit</span>
        </Link>
        <nav className="rs-nav" aria-label="Recruit">
          <p className="rs-label">Hiring</p>
          <Link title="Home" href="/recruit" aria-current={cur(on("/recruit", true))}>
            <Home size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Home</span>
          </Link>
          <Link
            title="Find talent"
            href="/recruit/find"
            aria-current={cur(on("/recruit/find") || on("/recruit/candidates"))}
          >
            <Search size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Find talent</span>
          </Link>
          <details className="rs-group" open={inRoles}>
            <summary title="Roles">
              <Briefcase size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Roles</span>
              <span className="rs-n">{roles.length}</span>
              <ChevronDown size={14} aria-hidden="true" className="rs-chev" />
            </summary>
            <div className="rs-sub">
              <p className="rail-card-h" aria-hidden="true">
                Roles
              </p>
              {roles.map((r) => (
                <Link key={r.id} href={`/recruit/roles/${r.id}`} aria-current={cur(path.includes(r.id))}>
                  <span className="rs-clip">{r.title}</span>
                  <span className="rs-n">{r.people}</span>
                </Link>
              ))}
              <Link href="/recruit/roles" aria-current={cur(on("/recruit/roles", true))} className="rs-add">
                + New role
              </Link>
            </div>
          </details>
          <Link title="Assessments" href="/recruit/assessments" aria-current={cur(inAssess)}>
            <ClipboardList size={18} strokeWidth={1.75} aria-hidden="true" />{" "}
            <span className="rs-text">Assessments</span>
            <Due n={counts.toMark} label="answers to mark" />
          </Link>
          <Link title="Messages" href="/recruit/messages" aria-current={cur(on("/recruit/messages"))}>
            <Mail size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Messages</span>
            <Due n={counts.followUps} label="follow-ups due" />
          </Link>
          <p className="rs-label">Workspace</p>
          <Link title="Notifications" href="/recruit/notifications" aria-current={cur(on("/recruit/notifications"))}>
            <Bell size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Notifications</span>
            <Due n={counts.notices} label="unread" />
          </Link>
          <Link title="Team and accounts" href="/recruit/team" aria-current={cur(on("/recruit/team"))}>
            <Users size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Team and accounts</span>
          </Link>
          <Link title="Audit trail" href="/recruit/audit" aria-current={cur(on("/recruit/audit"))}>
            <FileClock size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Audit trail</span>
          </Link>
          <Link title="Plan and billing" href="/recruit/billing" aria-current={cur(on("/recruit/billing"))}>
            <CreditCard size={18} strokeWidth={1.75} aria-hidden="true" />{" "}
            <span className="rs-text">Plan and billing</span>
          </Link>
          <Link href="/product#questions" title="Help">
            <HelpCircle size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Help</span>
          </Link>
        </nav>
        <div className="rs-bottom">
          <Link title="Settings" href="/recruit/settings" aria-current={cur(on("/recruit/settings"))}>
            <Settings size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Settings</span>
          </Link>
          <form action={signOut}>
            <button type="submit" title="Log out" className="rs-out">
              <LogOut size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="rs-text">Log out</span>
            </button>
          </form>
        </div>
      </aside>
      <RailBackdrop open={rail.open} onClose={() => rail.setOpen(false)} />
    </>
  );
}

export function RecruitTabs() {
  const path = usePathname();
  const items = [
    { href: "/recruit", label: "Home", icon: Home, on: path === "/recruit" },
    {
      href: "/recruit/find",
      label: "Find",
      icon: Search,
      on: path.startsWith("/recruit/find") || path.startsWith("/recruit/candidates"),
    },
    {
      href: "/recruit/roles",
      label: "Roles",
      icon: Briefcase,
      on: path.startsWith("/recruit/roles"),
    },
    { href: "/recruit/messages", label: "Messages", icon: Mail, on: path.startsWith("/recruit/messages") },
    {
      href: "/recruit/assessments",
      label: "Assess",
      icon: ClipboardList,
      on: path.startsWith("/recruit/assessments") || path.startsWith("/recruit/review"),
    },
  ];
  return (
    <nav className="rs-tabs" aria-label="Recruit">
      {items.map(({ href, label, icon: Icon, on }) => (
        <Link key={href} href={href} aria-current={on ? "page" : undefined}>
          <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function RecruitTop({
  name,
  company,
  waiting,
  signOut,
}: {
  name: string;
  company: string;
  waiting: number;
  signOut: () => Promise<void>;
}) {
  // "/" jumps to search, unless the person is already typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      document.getElementById("rs-q")?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <header className="rs-top">
      <Link href="/recruit" className="rs-brand rs-brand--top" aria-label="Dosinex recruit home">
        <Logo height={22} />
      </Link>
      <form action="/recruit/find" method="get" role="search" className="rs-gs">
        <Search size={16} aria-hidden="true" />
        <label className="sp-visually-hidden" htmlFor="rs-q">
          Search people
        </label>
        <input
          id="rs-q"
          name="q"
          type="search"
          placeholder="Search people, e.g. IFRS accountant in Abuja"
          maxLength={600}
        />
        <kbd aria-hidden="true">/</kbd>
      </form>
      <span style={{ flex: 1 }} />
      <ThemeToggle />
      <Link
        href="/recruit/notifications"
        className="rs-bell"
        aria-label={waiting ? `Notifications, ${waiting} unread` : "Notifications, none unread"}
      >
        <Bell size={17} strokeWidth={1.75} aria-hidden="true" />
        {waiting > 0 && <i aria-hidden="true" />}
      </Link>
      <Link href="/recruit/roles" className="sp-btn sp-btn--primary rs-newrole">
        <Plus size={16} aria-hidden="true" /> New role
      </Link>
      <UserMenu
        name={name}
        detail={company}
        links={[
          { href: "/recruit/notifications", label: "Notifications" },
          { href: "/recruit/team", label: "Team and accounts" },
          { href: "/recruit/audit", label: "Audit trail" },
          { href: "/recruit/billing", label: "Plan and billing" },
          { href: "/recruit/settings", label: "Settings" },
        ]}
        signOut={signOut}
      />
    </header>
  );
}
