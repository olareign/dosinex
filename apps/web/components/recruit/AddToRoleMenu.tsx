"use client";

import { ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { addToRoleAction, removeFromRoleAction } from "@/app/(recruit)/recruit/hiring-actions";
import { BOARD_STAGES, STAGE_LABEL, type Stage } from "@/content/assessments";

export type RoleOption = { id: string; title: string; people: number };

/** A message that says what happened and, for an add, lets the recruiter take it back. */
export function Toast({
  text,
  undo,
  onClose,
  error,
}: {
  text: string;
  undo?: () => void;
  onClose: () => void;
  error?: boolean;
}) {
  useEffect(() => {
    const t = setTimeout(onClose, error ? 9000 : 8000);
    return () => clearTimeout(t);
  }, [text, error, onClose]);
  return (
    <div className={`ft-toast${error ? " ft-toast--err" : ""}`} role={error ? "alert" : "status"}>
      <span>{text}</span>
      {undo && (
        <button type="button" onClick={undo}>
          Undo
        </button>
      )}
    </div>
  );
}

/**
 * "+ Add to <role>": one press adds to the role in front (or the first), the arrow chooses another role, the stage and a
 * private note. Says what happened in a toast with Undo.
 */
export function AddToRoleMenu({
  slug,
  name,
  roles,
  inRoles,
  preferred,
}: {
  slug: string;
  name: string;
  roles: RoleOption[];
  inRoles: { roleId: string; title: string; stage: Stage }[];
  preferred?: string;
}) {
  const free = roles.filter((r) => !inRoles.some((x) => x.roleId === r.id));
  const first = free.find((r) => r.id === preferred) ?? free[0];
  const [open, setOpen] = useState(false);
  const [roleId, setRoleId] = useState(first?.id ?? "");
  const [stage, setStage] = useState<Stage>("saved");
  const [note, setNote] = useState("");
  const [toast, setToast] = useState<{ text: string; error: boolean; undo?: () => void } | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const firstName = name.split(" ")[0] ?? name;

  const add = async (id: string, st: Stage, n: string) => {
    const title = roles.find((r) => r.id === id)?.title ?? "the role";
    await new Promise<void>((done) =>
      start(async () => {
        const r = await addToRoleAction(slug, id, st, n);
        if (!r.ok) setToast({ text: r.error, error: true });
        else if (r.id === "added")
          setToast({
            text: `${name} added to ${title} · ${STAGE_LABEL[st]}`,
            error: false,
            undo: () =>
              start(async () => {
                const u = await removeFromRoleAction(id, slug);
                setToast({ text: u.ok ? `${name} removed from ${title}.` : u.error, error: !u.ok });
              }),
          });
        else setToast({ text: r.notice ?? "Already in that role.", error: false });
        setOpen(false);
        setNote("");
        done();
      }),
    );
  };

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // The "A" key adds to the role in front, as the hint under the list says.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key.toLowerCase() !== "a" || e.metaKey || e.ctrlKey || e.altKey || !first) return;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName))) return;
      void add(first.id, "saved", "");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  if (roles.length === 0)
    return (
      <Link href="/recruit/roles" className="sp-btn sp-btn--primary">
        <Plus size={16} aria-hidden="true" /> Open a role to add {firstName}
      </Link>
    );

  return (
    <div className="ft-add" ref={box}>
      {inRoles.map((x) => (
        <span key={x.roleId} className={`hr-st hr-st--${x.stage}`}>
          {x.title}: {STAGE_LABEL[x.stage]}
        </span>
      ))}
      {free.length > 0 && (
        <span className="ft-sbtn">
          <button
            type="button"
            className="ft-split-main"
            disabled={pending}
            onClick={() => first && void add(first.id, "saved", "")}
          >
            <Plus size={16} aria-hidden="true" /> {pending ? "Adding…" : `Add to ${first?.title ?? "role"}`}
          </button>
          <button
            type="button"
            className="ft-split-more"
            aria-label="Choose role and stage"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </span>
      )}
      {open && (
        <div className="ft-pop" role="dialog" aria-label="Add to a role">
          <h3>Add {name} to</h3>
          <div role="radiogroup" aria-label="Role">
            {free.map((r) => (
              <label key={r.id} className={`ft-opt${roleId === r.id ? " on" : ""}`}>
                <input type="radio" name={`role-${slug}`} checked={roleId === r.id} onChange={() => setRoleId(r.id)} />
                <span className="ft-radio" aria-hidden="true" />
                {r.title}
                <small>
                  {r.people} {r.people === 1 ? "person" : "people"}
                </small>
              </label>
            ))}
          </div>
          <label className="ft-lbl">
            Stage
            <select className="sp-input" value={stage} onChange={(e) => setStage(e.target.value as Stage)}>
              {BOARD_STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="ft-lbl">
            Note, only you see it
            <input
              className="sp-input"
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Strong on IFRS 16; ask about notice period"
            />
          </label>
          <div className="ft-two">
            <button type="button" className="sp-btn sp-btn--ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="sp-btn sp-btn--primary"
              disabled={pending || !roleId}
              onClick={() => void add(roleId, stage, note)}
            >
              {pending ? "Adding…" : "Add"}
            </button>
          </div>
        </div>
      )}
      {toast && <Toast text={toast.text} error={toast.error} undo={toast.undo} onClose={() => setToast(null)} />}
    </div>
  );
}
