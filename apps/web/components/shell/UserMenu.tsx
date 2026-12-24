"use client";

import { ChevronDown, Download, ExternalLink, LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { GetApp } from "@/components/pwa/GetApp";

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

/**
 * The signed-in person, top right of every signed-in screen: a small tag that opens a menu with who they are, the
 * links that belong to them, and Sign out. It replaces the profile card that used to sit under the sidebar logo.
 */
export function UserMenu({
  name,
  detail,
  avatar,
  links = [],
  signOut,
}: {
  name: string;
  detail: string;
  avatar?: string;
  links?: { href: string; label: string; external?: boolean }[];
  signOut: () => Promise<void>;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (ref.current?.open && e.target instanceof Node && !ref.current.contains(e.target)) ref.current.open = false;
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.open = false;
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  const avatarEl = avatar ? (
    <Image className="um-avatar" src={avatar} alt="" width={32} height={32} unoptimized />
  ) : (
    <span className="um-avatar" aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
  return (
    <details ref={ref} className="um">
      <summary className="um-tag" aria-label={`Account menu for ${name}`}>
        {avatarEl}
        <span className="um-name">{name}</span>
        <ChevronDown size={14} aria-hidden="true" className="um-chev" />
      </summary>
      <div className="um-pop" role="menu">
        <div className="um-who">
          {avatarEl}
          <span>
            <b>{name}</b>
            <small>{detail}</small>
          </span>
        </div>
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            role="menuitem"
            {...(l.external ? { target: "_blank", rel: "noopener" } : {})}
            onClick={() => ref.current && (ref.current.open = false)}
          >
            {l.label}
            {l.external && <ExternalLink size={14} aria-hidden="true" />}
          </Link>
        ))}
        <GetApp className="um-app" role="menuitem" onAsk={() => ref.current && (ref.current.open = false)}>
          <Download size={15} aria-hidden="true" /> Get the app
        </GetApp>
        <form action={signOut}>
          <button type="submit" role="menuitem">
            <LogOut size={15} aria-hidden="true" /> Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
