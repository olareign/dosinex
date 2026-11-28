"use client";

import { Briefcase, CreditCard, LogOut, Search, Star } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { recruiterSignOut } from "@/app/(recruit)/recruit/actions";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const ITEMS = [
  { href: "/recruit", label: "Search", icon: Search },
  { href: "/recruit/roles", label: "Roles", icon: Briefcase },
  { href: "/recruit/shortlist", label: "Shortlist", icon: Star },
  { href: "/recruit/billing", label: "Plan", icon: CreditCard },
] as const;

/** Top bar on wide screens; on a phone the three items sit in a bottom tab bar with 44px targets. */
export function RecruitNav({ name, company, saved }: { name: string; company: string; saved: number }) {
  const path = usePathname();
  const current = (href: string) =>
    href === "/recruit"
      ? path === "/recruit" || path.startsWith("/recruit/candidates")
      : href === "/recruit/roles"
        ? path.startsWith("/recruit/roles") || path.startsWith("/recruit/assessments") || path.startsWith("/recruit/review")
        : path.startsWith(href);
  return (
    <header className="rc-head">
      <Link href="/recruit" className="rc-brand" aria-label="Dosinex recruit home">
        <Logo height={24} />
        <span className="rc-brand-tag">Recruit</span>
      </Link>
      <nav className="rc-nav" aria-label="Recruit">
        {ITEMS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={current(href) ? "page" : undefined}>
            <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>{label}</span>
            {href === "/recruit/shortlist" && saved > 0 && <b className="rc-count">{saved}</b>}
          </Link>
        ))}
      </nav>
      <div className="rc-who">
        <span>
          {name}
          <small>{company}</small>
        </span>
        <ThemeToggle />
        <form action={recruiterSignOut}>
          <button type="submit" className="rc-icon-btn" aria-label="Sign out" title="Sign out">
            <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </form>
      </div>
    </header>
  );
}
