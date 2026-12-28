"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { AdminResult } from "@/app/(platform)/admin/guard";
import { Button } from "@/components/sp/Button";
import { attempt } from "@/lib/admin-outcome";
import { AdminDialog } from "./Dialog";
import { useStatus } from "./Status";

/**
 * One admin action as a button: it can ask first, shows that it is working, and the status pop-up says how it ended. The page
 * refreshes itself when the action succeeds (the Server Action revalidates the admin pages).
 */
export function ActionButton<Args extends unknown[]>({
  label,
  pendingLabel,
  action,
  args,
  confirm,
  askCode,
  danger,
  primary,
  icon,
  className,
  ariaLabel,
}: {
  label: ReactNode;
  pendingLabel?: string;
  /**
   * A Server Action and the values to call it with. Pages cannot pass a closure to a client component, only these. With
   * `askCode`, the code the person types is added after them.
   */
  action: (...args: [...Args, code?: unknown]) => Promise<AdminResult>;
  args: Args;
  /** Ask before running. Leave out for changes that are easy to undo. */
  confirm?: { title: string; body: string; confirmLabel: string };
  /** For risky changes: also ask for a fresh code. Needs `confirm`. */
  askCode?: boolean;
  danger?: boolean;
  primary?: boolean;
  icon?: ReactNode;
  className?: string;
  ariaLabel?: string;
}) {
  // The props above already tie `args` to the action; TypeScript cannot follow a spread of a generic tuple any further.
  const run = action as (...values: unknown[]) => Promise<AdminResult>;
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const tell = useStatus();

  return (
    <>
      <Button
        size="sm"
        variant={primary ? "primary" : danger ? "ghost" : "default"}
        className={[danger ? "cms-danger" : "", className ?? ""].filter(Boolean).join(" ") || undefined}
        icon={icon}
        // Not `disabled`: that would drop the keyboard focus, and the pop-up could not give it back when it closes.
        aria-disabled={pending || undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (pending) return;
          if (confirm) setAsking(true);
          else start(async () => tell(await attempt(() => run(...args))));
        }}
      >
        {pending ? (pendingLabel ?? "Working…") : label}
      </Button>
      {confirm && (
        <AdminDialog
          open={asking}
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.confirmLabel}
          pendingLabel={pendingLabel}
          danger={danger}
          askCode={askCode}
          onClose={() => setAsking(false)}
          onConfirm={(code) => (askCode ? run(...args, code) : run(...args))}
        />
      )}
    </>
  );
}
