"use client";

import { signOutAction } from "@/app/(admin)/dashboard/actions";
import { RailFlyouts } from "@/components/ui/RailFlyouts";
import {
  ClipboardCheck,
  Award,
  Briefcase,
  CreditCard,
  FileText,
  FolderKanban,
  Gift,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  ChevronDown,
  Lock,
  MessageSquareQuote,
  Palette,
  LogOut,
  Settings,
  Sparkles,
  Target,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { RailBackdrop, RailToggle, useRail } from "@/components/shell/Rail";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef } from "react";
import { Logo } from "@/components/brand/Logo";
import { useNavDrawer } from "./NavDrawer";

const ICONS = {
  setup: Sparkles,
  overview: LayoutDashboard,
  profile: UserRound,
  design: Palette,
  experiences: Briefcase,
  projects: FolderKanban,
  certifications: Award,
  education: GraduationCap,
  testimonials: MessageSquareQuote,
  referees: Users,
  tailor: Target,
  cv: FileText,
  leads: Inbox,
  settings: Settings,
  billing: CreditCard,
  referrals: Gift,
  assessments: ClipboardCheck,
  content: FolderKanban,
} satisfies Record<string, LucideIcon>;

export type NavIcon = keyof typeof ICONS;

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Items with the same group sit under one heading. */
  group?: string;
  count?: number;
  /** Highlighted count, e.g. unread leads. */ badge?: number;
  /** What the badge counts, for screen readers. Defaults to "unread". */
  badgeLabel?: string;
  /** Pages that sit under this one, shown as a short collapsible list so the menu stays short. */
  children?: NavItem[];
};

export function Sidebar({
  items,
  locked = false,
  chart,
}: {
  items: NavItem[];
  /** A new page is held on the setup guide: the other sections are visible but cannot be opened. */
  locked?: boolean;
  /** Server-rendered 7-day chart. */
  chart?: React.ReactNode;
}) {
  const pathname = usePathname();
  const drawer = useNavDrawer();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Opening the drawer moves focus into it.
  useEffect(() => {
    if (drawer.open) closeRef.current?.focus();
  }, [drawer.open]);
  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const rail = useRail();
  return (
    <>
      <aside
        id="cms-drawer"
        className={`cms-sidebar${rail.open ? " rail-open" : ""}`}
        aria-label="Dashboard"
        data-open={drawer.open}
        onPointerDown={rail.onPointerDown}
      >
        <RailToggle
          open={rail.open}
          onToggle={() => rail.setOpen((o) => !o)}
          toggleRef={rail.toggleRef}
          controls="cms-drawer"
        />
        <RailFlyouts rail="#cms-drawer" groups=".cms-nav-group" expanded={rail.open} />
        <div className="cms-side-head">
          <Link href={locked ? "/dashboard/setup" : "/dashboard"} className="cms-brand">
            <Logo height={26} withMark />
          </Link>
          <button
            ref={closeRef}
            type="button"
            className="cms-drawer-close"
            onClick={drawer.hide}
            aria-label="Close menu"
          >
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <nav className="cms-nav" aria-label="Sections">
          {items.map((item, i) => {
            const Icon = ICONS[item.icon];
            const closed = locked && item.icon !== "setup";
            if (item.children && !closed) {
              const open = item.children.some((c) => isActive(c.href));
              const total = item.children.reduce((n, c) => n + (c.count ?? 0), 0);
              return (
                <Fragment key={item.label}>
                  {item.group && item.group !== items[i - 1]?.group && <p className="cms-nav-label">{item.group}</p>}
                  <details className="cms-nav-group" open={open}>
                    <summary title={item.label}>
                      <Icon className="cms-nav-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
                      <span className="cms-nav-text">{item.label}</span>
                      <span className="cms-count">{total}</span>
                      <ChevronDown className="cms-nav-chev" size={14} aria-hidden="true" />
                    </summary>
                    <div className="cms-nav-sub">
                      <p className="rail-card-h" aria-hidden="true">
                        {item.label}
                      </p>
                      {item.children.map((c) => (
                        <Link key={c.href} href={c.href} aria-current={isActive(c.href) ? "page" : undefined}>
                          <span className="cms-nav-text">{c.label}</span>
                          {c.count !== undefined && <span className="cms-count">{c.count}</span>}
                        </Link>
                      ))}
                    </div>
                  </details>
                </Fragment>
              );
            }
            return (
              <Fragment key={item.href}>
                {item.group && item.group !== items[i - 1]?.group && <p className="cms-nav-label">{item.group}</p>}
                {closed ? (
                  <span className="cms-nav-closed" aria-disabled="true" title="Finish setup, or skip it, to open this">
                    <Icon className="cms-nav-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span className="cms-nav-text">{item.label}</span>
                    <Lock className="cms-nav-lock" size={13} strokeWidth={1.75} aria-hidden="true" />
                    <span className="sp-visually-hidden">Locked until setup is finished or skipped</span>
                  </span>
                ) : (
                  <Link href={item.href} title={item.label} aria-current={isActive(item.href) ? "page" : undefined}>
                    <Icon className="cms-nav-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span className="cms-nav-text">{item.label}</span>
                    {item.badge ? (
                      <span className="cms-badge" aria-label={`${item.badge} ${item.badgeLabel ?? "unread"}`}>
                        {item.badge}
                      </span>
                    ) : (
                      item.count !== undefined && <span className="cms-count">{item.count}</span>
                    )}
                  </Link>
                )}
              </Fragment>
            );
          })}
        </nav>
        {chart}
        {/* Same footer as the recruiter's menu: Settings and Log out, always at the bottom. */}
        <div className="rs-bottom cms-bottom">
          <Link
            href="/dashboard/settings"
            title="Settings"
            aria-current={isActive("/dashboard/settings") ? "page" : undefined}
          >
            <Settings size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="cms-nav-text">Settings</span>
          </Link>
          <form action={signOutAction}>
            <button type="submit" title="Log out" className="rs-out">
              <LogOut size={18} strokeWidth={1.75} aria-hidden="true" /> <span className="cms-nav-text">Log out</span>
            </button>
          </form>
        </div>
      </aside>
      <RailBackdrop open={rail.open} onClose={() => rail.setOpen(false)} />
      <button
        type="button"
        className="cms-scrim"
        data-open={drawer.open}
        onClick={drawer.hide}
        aria-label="Close menu"
        tabIndex={-1}
      />
    </>
  );
}
