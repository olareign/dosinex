"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteAccountAction } from "@/app/(platform)/admin/actions";
import { Button } from "@/components/sp/Button";
import { AdminDialog } from "./Dialog";

/** Deleting an account cannot be undone, so the page address has to be typed and a fresh code given first. */
export function DeleteAccount({ slug }: { slug: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");

  return (
    <>
      <Button size="sm" variant="ghost" className="cms-danger" onClick={() => setOpen(true)}>
        Delete account…
      </Button>
      <AdminDialog
        open={open}
        title={`Delete /${slug}?`}
        body="This removes the account, its page, enquiries, saved CVs and view history for good. Uploaded files stay in storage. It cannot be undone."
        confirmLabel="Delete for good"
        pendingLabel="Deleting…"
        danger
        askCode
        onClose={() => {
          setOpen(false);
          setTyped("");
        }}
        onConfirm={async (code) => {
          if (typed !== slug) return { ok: false, here: true, error: `Type ${slug} to confirm.` };
          const result = await deleteAccountAction(slug, typed, code);
          if (result.ok) router.push("/admin/users");
          return result;
        }}
      >
        <div className="sp-field">
          <label htmlFor="delete-address">
            Type <b>{slug}</b> to confirm
          </label>
          <input
            id="delete-address"
            className="sp-input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={slug}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
      </AdminDialog>
    </>
  );
}
