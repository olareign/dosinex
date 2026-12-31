"use client";

import { describeRecallChanges, FieldList, FIELDS_MOST, type RecallSettings } from "@dosinex/recall/admin";
import { useState } from "react";
import { saveRecallSettingsAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

/**
 * The fields of work on the desktop card. People pick one during a call, or type their own, and it goes to the AI
 * beside the job. Shown in this order. The card takes the list from here, so a change reaches it on the next call.
 */
export function FieldsForm({ saved, version }: { saved: RecallSettings; version: number }) {
  const [draft, setDraft] = useState<string[]>(saved.fields);
  const [adding, setAdding] = useState("");
  const [open, setOpen] = useState(false);
  const next = { ...saved, fields: draft.map((f) => f.trim()) };
  const checked = FieldList.safeParse(next.fields);
  const problem = checked.success ? "" : (checked.error.issues[0]?.message ?? "Check the fields.");
  const changes = checked.success ? describeRecallChanges(saved, next) : [];
  const move = (i: number, by: number) =>
    setDraft((d) => {
      const out = [...d];
      [out[i], out[i + by]] = [out[i + by]!, out[i]!];
      return out;
    });
  return (
    <section className="adr-speeds" aria-labelledby="fields-title">
      <div className="adr-speeds-head">
        <div>
          <h2 id="fields-title">Fields of work on the desktop card</h2>
          <p className="ad-note">
            People pick one during a call, or type their own, and the answers lean on its usual tools and terms. Up to{" "}
            {FIELDS_MOST} fields, shown in this order.
          </p>
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (changes.length) setOpen(true);
        }}
      >
        <ul className="adr-fields">
          {draft.map((f, i) => (
            <li className="adr-line" key={`${i}-${f}`}>
              <span>
                <b>{f}</b>
              </span>
              <span className="adr-fields-acts">
                <Button type="button" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)}>
                  Up<span className="sp-visually-hidden">: {f}</span>
                </Button>
                <Button type="button" variant="ghost" disabled={i === draft.length - 1} onClick={() => move(i, 1)}>
                  Down<span className="sp-visually-hidden">: {f}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={draft.length === 1}
                  onClick={() => setDraft((d) => d.filter((_, n) => n !== i))}
                >
                  Remove<span className="sp-visually-hidden">: {f}</span>
                </Button>
              </span>
            </li>
          ))}
        </ul>
        <div className="adr-fields-add">
          <input
            className="sp-input"
            aria-label="A new field of work"
            placeholder="Add a field, such as Security"
            maxLength={40}
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (adding.trim()) setDraft((d) => [...d, adding.trim()]);
              setAdding("");
            }}
          />
          <Button
            type="button"
            disabled={!adding.trim()}
            onClick={() => {
              setDraft((d) => [...d, adding.trim()]);
              setAdding("");
            }}
          >
            Add
          </Button>
        </div>
        {problem && (
          <p className="adr-speeds-problem" role="alert">
            {problem}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!changes.length}>
          Save fields
        </Button>
      </form>
      <AdminDialog
        open={open}
        title="Save the fields of work?"
        body={
          <ul className="adr-changes">
            {changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        }
        confirmLabel="Save"
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => saveRecallSettingsAction(next, version, code)}
      />
    </section>
  );
}
