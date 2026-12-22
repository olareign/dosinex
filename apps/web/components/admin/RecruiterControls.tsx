"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteRecruiterAction, giveRecruiterDaysAction } from "@/app/(platform)/admin/actions";
import { Button } from "@/components/sp/Button";
import { AdminDialog } from "./Dialog";

/** Adds free days to a recruiter's access. Asks for a fresh code, like every plan change. */
export function GiveDays({ id, name }: { id: string; name: string }) {
  const [days, setDays] = useState(14);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="ad-inline">
      <label className="sp-visually-hidden" htmlFor="free-days">
        Free days
      </label>
      <select
        id="free-days"
        className="ad-select"
        value={days}
        onChange={(e) => {
          setDays(Number(e.target.value));
          setMessage(null);
        }}
      >
        {[7, 14, 30, 90].map((n) => (
          <option key={n} value={n}>
            {n} days
          </option>
        ))}
      </select>
      <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
        Give free days
      </Button>
      <span className="ad-result" role="status" aria-live="polite">
        {message}
      </span>
      <AdminDialog
        open={open}
        title={`Give ${name} ${days} free days?`}
        body="The days are added after any access they still have. Nothing is charged."
        confirmLabel={`Give ${days} days`}
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={async (code) => {
          const result = await giveRecruiterDaysAction(id, days, code);
          if (result.ok) setMessage(result.message ?? "Saved.");
          return result;
        }}
      />
    </div>
  );
}

/** Deleting cannot be undone, so the word has to be typed and a fresh code given first. */
export function DeleteRecruiter({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  return (
    <>
      <Button size="sm" variant="ghost" className="cms-danger" onClick={() => setOpen(true)}>
        Delete recruiter…
      </Button>
      <AdminDialog
        open={open}
        title={`Delete ${name}?`}
        body="This removes the account, its roles, saved people, assessments and every answer candidates gave, for good. It cannot be undone."
        confirmLabel="Delete for good"
        pendingLabel="Deleting…"
        danger
        askCode
        onClose={() => {
          setOpen(false);
          setTyped("");
        }}
        onConfirm={async (code) => {
          if (typed !== "DELETE") return { ok: false, error: "Type DELETE to confirm." };
          const result = await deleteRecruiterAction(id, typed, code);
          if (result.ok) router.push("/admin/recruiters");
          return result;
        }}
      >
        <div className="sp-field">
          <label htmlFor="delete-word">
            Type <b>DELETE</b> to confirm
          </label>
          <input
            id="delete-word"
            className="sp-input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="DELETE"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      </AdminDialog>
    </>
  );
}
