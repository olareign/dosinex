"use client";

import { Bell, Menu, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { MENU_BUTTON_ID, useNavDrawer } from "@/components/cms/NavDrawer";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import type { Attention } from "@/lib/admin-dashboard";

/** The top of every admin page: who you are, find someone, today's date, light or dark, and what needs you. */
export function AdminHeader({
  hello,
  day,
  date,
  attention,
  canInvite,
}: {
  hello: string;
  day: string;
  date: string;
  attention: Attention[];
  canInvite: boolean;
}) {
  const pathname = usePathname();
  const drawer = useNavDrawer();
  return (
    <>
      <div className="ad-phonebar">
        <button
          id={MENU_BUTTON_ID}
          type="button"
          className="ad-round"
          onClick={drawer.show}
          aria-label="Open menu"
          aria-expanded={drawer.open}
          aria-controls="cms-drawer"
        >
          <Menu size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <Logo height={24} />
        <ThemeToggle />
      </div>
      <header className="ad-top">
        {pathname === "/admin" && (
          <div className="ad-hello">
            <h1>{hello}</h1>
            <p>Here’s what needs you today.</p>
          </div>
        )}
        <form action="/admin/users" method="get" role="search" className="ad-find">
          <input className="sp-input" type="search" name="q" aria-label="Search users" placeholder="Search users" />
        </form>
        <div className="ad-top-end">
          <span className="ad-date">
            <b>{date}</b>
            <small>{day}</small>
          </span>
          <ThemeToggle className="ad-top-theme" />
          <Notices items={attention} />
        </div>
        {/* The Team page has its own, beside the list. */}
        {canInvite && pathname !== "/admin/team" && (
          <Link href="/admin/team?invite=1" className="sp-btn sp-btn--primary ad-invite">
            <Plus size={18} aria-hidden="true" />
            Invite sub-admin
          </Link>
        )}
      </header>
    </>
  );
}

function Notices({ items }: { items: Attention[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const [seen, setSeen] = useState(pathname);
  if (seen !== pathname) {
    setSeen(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div className="ad-bell" ref={box}>
      <button
        ref={button}
        type="button"
        className="ad-round ad-round--card"
        aria-expanded={open}
        aria-label={items.length ? `${items.length} need your attention` : "Nothing needs your attention"}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
        {items.length > 0 && <i aria-hidden="true" />}
      </button>
      {open && (
        <div className="ad-pop">
          {items.length === 0 && <p>Nothing new.</p>}
          {items.map((i) => (
            <NoticeRow key={i.id} item={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function NoticeRow({ item }: { item: Attention }) {
  const inner = (
    <>
      <span className="ad-line-text">
        <b>{item.title}</b>
        <small>{item.kind}</small>
      </span>
      <span className={`ad-chip ad-chip--${item.tone}`}>{item.label}</span>
    </>
  );
  return item.href ? (
    <Link href={item.href} className="ad-line">
      {inner}
    </Link>
  ) : (
    <div className="ad-line">{inner}</div>
  );
}
