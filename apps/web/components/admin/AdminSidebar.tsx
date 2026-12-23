"use client";

import { ADMIN_ROLE_LABELS, can, type AdminRole } from "@dosinex/shared";
import { LogOut, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOutAdminAction } from "@/app/(platform)/admin/access-actions";
import { Logo } from "@/components/brand/Logo";
import { useNavDrawer } from "@/components/cms/NavDrawer";
import { RailBackdrop, RailToggle, useRail } from "@/components/shell/Rail";
import { Avatar } from "./Avatar";
import { ADMIN_NAV, RECALL_HOME, RECALL_NAV } from "./nav";

/** The admin console's menu: a sidebar on a desktop, an icon rail that opens on a tablet, a drawer on a phone. Only pages the role may open are in it. */
export function AdminSidebar({
  name,
  role,
  counts,
  twoStep,
}: {
  name: string;
  role: AdminRole;
  /** How many things need someone on a page, by its address. */
  counts: Record<string, number>;
  /** For Owners: how many of the team have two-step sign-in on. */
  twoStep: { on: number; of: number } | null;
}) {
  const pathname = usePathname();
  const drawer = useNavDrawer();
  const rail = useRail();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (drawer.open) closeRef.current?.focus();
  }, [drawer.open]);
  // Team, Admin history and System belong to both products, so opening one keeps the menu you came from.
  const here = pathname.startsWith(RECALL_HOME)
    ? "recall"
    : ADMIN_NAV.some((n) => n.shared && pathname.startsWith(n.href))
      ? null
      : "dosinex";
  const [product, setProduct] = useState<"dosinex" | "recall">(here ?? "dosinex");
  if (here && here !== product) setProduct(here);
  const isActive = (href: string) =>
    href === "/admin" || href === RECALL_HOME ? pathname === href : pathname.startsWith(href);

  return (
    <>
      <aside
        id="cms-drawer"
        className={`cms-sidebar ad-side${rail.open ? " rail-open" : ""}`}
        aria-label="Admin"
        data-open={drawer.open}
        onPointerDown={rail.onPointerDown}
      >
        <RailToggle
          open={rail.open}
          onToggle={() => rail.setOpen((o) => !o)}
          toggleRef={rail.toggleRef}
          controls="cms-drawer"
        />
        <div className="ad-side-head">
          <Link href="/admin" className="ad-brand">
            <Logo height={26} withMark />
            <span>Admin dashboard</span>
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
        {can(role, "recall.view") && (
          <nav className="ad-product" aria-label="Product">
            <Link href="/admin" aria-current={product === "dosinex" ? "true" : undefined} title="Dosinex">
              <i aria-hidden="true">D</i>
              <span>Dosinex</span>
            </Link>
            <Link href={RECALL_HOME} aria-current={product === "recall" ? "true" : undefined} title="Recall">
              <i aria-hidden="true">R</i>
              <span>Recall</span>
            </Link>
          </nav>
        )}
        <nav className="ad-nav" aria-label="Admin sections">
          {(product === "recall" ? RECALL_NAV : ADMIN_NAV)
            .filter((n) => !n.needs || can(role, n.needs))
            .map(({ href, label, icon: Icon, group }) => (
              <Link
                key={href}
                href={href}
                title={label}
                data-group={group}
                aria-current={isActive(href) ? "page" : undefined}
              >
                <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{label}</span>
                {counts[href] ? (
                  <b className="ad-count">
                    {counts[href]}
                    <span className="sp-visually-hidden"> need attention</span>
                  </b>
                ) : null}
              </Link>
            ))}
        </nav>
        <div className="ad-side-foot">
          {twoStep && twoStep.on < twoStep.of && (
            <Link href="/admin/team" className="ad-safety">
              <b>
                {twoStep.of - twoStep.on} {twoStep.of - twoStep.on === 1 ? "admin is" : "admins are"} not set up
              </b>
              <span>They still need to turn on two-step sign-in.</span>
            </Link>
          )}
          <Link
            href="/admin/account"
            className="ad-me"
            title="Your account"
            aria-current={isActive("/admin/account") ? "page" : undefined}
          >
            <Avatar name={name} />
            <span>
              <b>{name}</b>
              <small>{ADMIN_ROLE_LABELS[role]}</small>
            </span>
          </Link>
          <form action={signOutAdminAction}>
            <button type="submit" className="ad-out" title="Sign out">
              <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Sign out</span>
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
