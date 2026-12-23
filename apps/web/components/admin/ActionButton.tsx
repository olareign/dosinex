"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { AdminResult } from "@/app/(platform)/admin/guard";
import { Button } from "@/components/sp/Button";
import { AdminDialog } from "./Dialog";

/**
 * One admin action as a button: it can ask first, shows that it is working, and says in words what happened. The page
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
  const [result, setResult] = useState<AdminResult | null>(null);

  return (
    <>
      <Button
        size="sm"
        variant={primary ? "primary" : danger ? "ghost" : "default"}
        className={[danger ? "cms-danger" : "", className ?? ""].filter(Boolean).join(" ") || undefined}
        icon={icon}
        disabled={pending}
        aria-label={ariaLabel}
        onClick={() => {
          setResult(null);
          if (confirm) setAsking(true);
          else start(async () => setResult(await run(...args)));
        }}
      >
        {pending ? (pendingLabel ?? "Working…") : label}
      </Button>
      <span className="ad-result" role="status" aria-live="polite">
        {result && !result.ok ? <span className="sp-field-error">{result.error}</span> : result?.message}
      </span>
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
          onConfirm={async (code) => {
            const r = askCode ? await run(...args, code) : await run(...args);
            if (r.ok) setResult(r);
            return r;
          }}
        />
      )}
    </>
  );
}
