"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { addManyToRoleAction } from "@/app/(recruit)/recruit/hiring-actions";
import { Avatar } from "./Avatar";
import { Toast, type RoleOption } from "./AddToRoleMenu";

export type Row = {
  slug: string;
  name: string;
  headline: string;
  meta: string;
  met: number;
  asked: number;
  stage: string;
  stageClass: string;
  href: string;
};

/** The results beside the profile: pick several with the boxes, or walk the list with the arrow keys. */
export function TalentList({
  rows,
  selected,
  roles,
  preferred,
}: {
  rows: Row[];
  selected: string;
  roles: RoleOption[];
  preferred?: string;
}) {
  const router = useRouter();
  const [ticked, setTicked] = useState<string[]>([]);
  const [roleId, setRoleId] = useState(
    preferred && roles.some((r) => r.id === preferred) ? preferred : (roles[0]?.id ?? ""),
  );
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const i = rows.findIndex((r) => r.slug === selected);
      const next = rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next && next.slug !== selected) {
        e.preventDefault();
        router.replace(next.href, { scroll: false });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rows, selected, router]);

  const toggle = (slug: string) => setTicked((t) => (t.includes(slug) ? t.filter((x) => x !== slug) : [...t, slug]));
  const addAll = () =>
    start(async () => {
      const r = await addManyToRoleAction(ticked, roleId);
      setToast({ text: r.ok ? (r.notice ?? "Added.") : r.error, error: !r.ok });
      if (r.ok) setTicked([]);
    });
  const roleTitle = roles.find((r) => r.id === roleId)?.title;

  return (
    <div className="tl-listwrap">
      {ticked.length > 0 && (
        <div className="tl-bulk" role="status">
          <span>{ticked.length} selected</span>
          <span style={{ flex: 1 }} />
          {roles.length > 1 && (
            <label className="sp-visually-hidden" htmlFor="tl-bulk-role">
              Role
            </label>
          )}
          {roles.length > 1 && (
            <select id="tl-bulk-role" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={addAll} disabled={pending || !roleId} className="tl-bulk-add">
            {pending ? "Adding…" : roleTitle ? `Add to ${roleTitle}` : "Open a role first"}
          </button>
          <button type="button" onClick={() => setTicked([])}>
            Clear
          </button>
        </div>
      )}
      <section className="hr-card tl-list" aria-label="Results">
        {rows.map((r) => (
          <article key={r.slug} className={`tl-res${r.slug === selected ? " on" : ""}`}>
            <input
              type="checkbox"
              className="tl-cb"
              checked={ticked.includes(r.slug)}
              onChange={() => toggle(r.slug)}
              aria-label={`Select ${r.name}`}
            />
            <a
              href={r.href}
              className="tl-res-link"
              aria-current={r.slug === selected ? "true" : undefined}
              onClick={(e) => {
                e.preventDefault();
                router.replace(r.href, { scroll: false });
              }}
            >
              <Avatar name={r.name} size={38} />
              <span className="tl-res-body">
                <span className="tl-res-top">
                  <b>{r.name}</b>
                  <span className={`hr-st hr-st--${r.stageClass}`}>{r.stage}</span>
                </span>
                <span className="tl-ln">{r.headline}</span>
                <span className="tl-mt">
                  {r.meta && <span>{r.meta}</span>}
                  {r.asked > 0 && (
                    <span className="tl-fit">
                      <span className="tl-dots" aria-hidden="true">
                        {Array.from({ length: Math.min(r.asked, 6) }, (_, i) => (
                          <i key={i} className={i < r.met ? "y" : ""} />
                        ))}
                      </span>
                      {r.met} of {r.asked} asked for
                    </span>
                  )}
                </span>
              </span>
            </a>
          </article>
        ))}
        <p className="tl-keys">↑ ↓ to move · A to add · / to search</p>
      </section>
      {toast && <Toast text={toast.text} error={toast.error} onClose={() => setToast(null)} />}
    </div>
  );
}
