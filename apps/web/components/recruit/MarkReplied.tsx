"use client";

import { useState, useTransition } from "react";
import { markRepliedAction, undoRepliedAction } from "@/app/(recruit)/recruit/hiring-actions";
import { Toast } from "./AddToRoleMenu";

/** "Mark replied" on a message row, with Undo in the toast. */
export function MarkReplied({ slug, name }: { slug: string; name: string }) {
  const [toast, setToast] = useState<{ text: string; error: boolean; undo?: () => void } | null>(null);
  const [pending, start] = useTransition();
  const mark = () =>
    start(async () => {
      const r = await markRepliedAction(slug);
      if (!r.ok) return setToast({ text: r.error, error: true });
      setToast({
        text: `${name}: ${r.notice}`,
        error: false,
        undo: r.moved.length
          ? () =>
              start(async () => {
                const u = await undoRepliedAction(slug, r.moved);
                setToast({ text: u.ok ? `${name} put back.` : u.error, error: !u.ok });
              })
          : undefined,
      });
    });
  return (
    <>
      <button type="button" className="sp-btn sp-btn--ghost hr-sm" onClick={mark} disabled={pending}>
        {pending ? "Saving…" : "Mark replied"}
      </button>
      {toast && <Toast text={toast.text} error={toast.error} undo={toast.undo} onClose={() => setToast(null)} />}
    </>
  );
}
