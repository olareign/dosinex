"use client";

import { useState } from "react";
import { setPlanAction } from "@/app/(platform)/admin/actions";
import { Button } from "@/components/sp/Button";
import type { UserPlan } from "@/content/schemas";
import { AdminDialog } from "./Dialog";

const LABEL: Record<UserPlan, string> = { free: "Free", pro: "Pro" };

/** Moves someone to Pro with no end date, or back to Free. Asks for a fresh code. */
export function PlanControl({ slug, plan }: { slug: string; plan: UserPlan }) {
  const [choice, setChoice] = useState<UserPlan>(plan);
  const [open, setOpen] = useState(false);

  return (
    <div className="ad-inline">
      <label className="sp-visually-hidden" htmlFor={`plan-${slug}`}>
        Plan
      </label>
      <select
        id={`plan-${slug}`}
        className="ad-select"
        value={choice}
        onChange={(e) => setChoice(e.target.value as UserPlan)}
      >
        <option value="free">Free</option>
        <option value="pro">Pro, no end date</option>
      </select>
      <Button size="sm" variant="primary" onClick={() => setOpen(true)} disabled={choice === plan}>
        Save plan
      </Button>
      <AdminDialog
        open={open}
        title={`Move /${slug} to ${LABEL[choice]}?`}
        body={
          choice === "pro"
            ? "They get everything in Pro until you change it back. Nothing is charged."
            : "They keep what they made, with Free limits from now on. A plan they paid for still runs to its end."
        }
        confirmLabel={`Move to ${LABEL[choice]}`}
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => setPlanAction(slug, choice, code)}
      />
    </div>
  );
}
