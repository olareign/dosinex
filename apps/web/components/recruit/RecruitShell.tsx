"use client";

import { Briefcase, ChevronDown, CreditCard, HelpCircle, Home, Search, Star } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { UserMenu } from "@/components/shell/UserMenu";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

type Role = { id: string; title: string; people: number };

/** Left menu on a wide screen, bottom tabs on a phone. Short on purpose: Home, Find talent, Roles, Shortlist, Plan. */
export function RecruitSide({ roles, saved }: { roles: Role[]; saved: number }) {
  const path = usePathname();
  const on = (href: string, exact = false) => (exact ? path === href : path === href || path.startsWith(`${href}/`));
  const inRoles =
    path.startsWith("/recruit/roles") || path.startsWith("/recruit/assessments") || path.startsWith("/recruit/review");
  const cur = (v: boolean) => (v ? ("page" as const) : undefined);
  return (
    <aside className="rs-side" aria-label="Recruit menu">
      <Link href="/recruit" className="rs-brand" aria-label="Dosinex recruit home">
        <Logo height={24} />
        <span className="rs-tag">Recruit</span>
      </Link>
      <nav className="rs-nav" aria-label="Recruit">
        <p className="rs-label">Hiring</p>
        <Link href="/recruit" aria-current={cur(on("/recruit", true))}>
          <Home size={18} strokeWidth={1.75} aria-hidden="true" /> Home
        </Link>
        <Link href="/recruit/find" aria-current={cur(on("/recruit/find") || on("/recruit/candidates"))}>
          <Search size={18} strokeWidth={1.75} aria-hidden="true" /> Find talent
        </Link>
        <details className="rs-group" open={inRoles}>
          <summary>
            <Briefcase size={18} strokeWidth={1.75} aria-hidden="true" /> Roles
            <span className="rs-n">{roles.length}</span>
            <ChevronDown size={14} aria-hidden="true" className="rs-chev" />
          </summary>
          <div className="rs-sub">
            {roles.map((r) => (
              <Link key={r.id} href={`/recruit/roles/${r.id}`} aria-current={cur(path.includes(r.id))}>
                <span className="rs-clip">{r.title}</span>
                <span className="rs-n">{r.people}</span>
              </Link>
            ))}
            <Link href="/recruit/roles" aria-current={cur(on("/recruit/roles", true))} className="rs-add">
              {roles.length ? "All roles and new role" : "+ Open a role"}
            </Link>
          </div>
        </details>
        <Link href="/recruit/shortlist" aria-current={cur(on("/recruit/shortlist"))}>
          <Star size={18} strokeWidth={1.75} aria-hidden="true" /> Shortlist
          {saved > 0 && <span className="rs-n">{saved}</span>}
        </Link>
        <p className="rs-label">Account</p>
        <Link href="/recruit/billing" aria-current={cur(on("/recruit/billing"))}>
          <CreditCard size={18} strokeWidth={1.75} aria-hidden="true" /> Plan and billing
        </Link>
        <Link href="/product#questions">
          <HelpCircle size={18} strokeWidth={1.75} aria-hidden="true" /> Help
        </Link>
      </nav>
    </aside>
  );
}

export function RecruitTabs({ saved }: { saved: number }) {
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
      on:
        path.startsWith("/recruit/roles") ||
        path.startsWith("/recruit/assessments") ||
        path.startsWith("/recruit/review"),
    },
    { href: "/recruit/shortlist", label: "Shortlist", icon: Star, on: path.startsWith("/recruit/shortlist") },
    { href: "/recruit/billing", label: "Plan", icon: CreditCard, on: path.startsWith("/recruit/billing") },
  ];
  return (
    <nav className="rs-tabs" aria-label="Recruit">
      {items.map(({ href, label, icon: Icon, on }) => (
        <Link key={href} href={href} aria-current={on ? "page" : undefined}>
          <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
          {href === "/recruit/shortlist" && saved > 0 && <b className="rs-n">{saved}</b>}
        </Link>
      ))}
    </nav>
  );
}

export function RecruitTop({
  name,
  company,
  signOut,
}: {
  name: string;
  company: string;
  signOut: () => Promise<void>;
}) {
  return (
    <header className="rs-top">
      <Link href="/recruit" className="rs-brand rs-brand--top" aria-label="Dosinex recruit home">
        <Logo height={22} />
      </Link>
      <span style={{ flex: 1 }} />
      <ThemeToggle />
      <UserMenu
        name={name}
        detail={company}
        links={[
          { href: "/recruit/billing", label: "Plan and billing" },
          { href: "/recruit/shortlist", label: "Shortlist" },
        ]}
        signOut={signOut}
      />
    </header>
  );
}
