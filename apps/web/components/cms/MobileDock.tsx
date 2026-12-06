"use client";

import { FolderKanban, Inbox, LayoutDashboard, LayoutGrid, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavDrawer } from "./NavDrawer";

type Item = { href: string; label: string; icon: LucideIcon };

const MAIN_ITEMS: Item[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  { href: "/dashboard/projects", label: "Projects", icon: FolderKanban },
  { href: "/dashboard/leads", label: "Leads", icon: Inbox },
];

function isActive(pathname: string, href: string) {
  return href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** A compact mobile shortcut bar; the full section tree remains in the dashboard drawer. */
export function MobileDock({ locked = false, unread = 0 }: { locked?: boolean; unread?: number }) {
  const pathname = usePathname();
  const drawer = useNavDrawer();
  const items = locked ? [{ href: "/dashboard/setup", label: "Setup", icon: Sparkles }] : MAIN_ITEMS;

  return (
    <nav className="cms-dock" aria-label="Dashboard navigation" data-locked={locked || undefined}>
      {items.map(({ href, label, icon: Icon }) => {
        const current = isActive(pathname, href);
        return (
          <Link key={href} href={href} aria-current={current ? "page" : undefined}>
            <span className="cms-dock-icon">
              <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
              {label === "Leads" && unread > 0 && (
                <span className="cms-dock-badge" aria-label={`${unread} unread leads`}>
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </span>
            <span className="cms-dock-label">{label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        aria-controls="cms-drawer"
        aria-expanded={drawer.open}
        onClick={() => (drawer.open ? drawer.hide() : drawer.show())}
      >
        <span className="cms-dock-icon">
          <LayoutGrid size={19} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="cms-dock-label">More</span>
      </button>
    </nav>
  );
}
