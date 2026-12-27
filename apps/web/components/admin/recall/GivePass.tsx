"use client";

import { passDays, type PassDays, passTier } from "@dosinex/recall";
import { GivePassInput } from "@dosinex/recall/admin";
import { Check } from "lucide-react";
import { useState } from "react";
import { giveRecallPassAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

type Kind = GivePassInput["days"];
type Like = { days: PassDays; liveHours: number; practices: number };
const KINDS: Kind[] = [1, 7, 30];
const FIELDS = [
  ["lasts", "Days it lasts", "30"],
  ["liveHours", "Live hours", "40"],
  ["practices", "Practices", "25"],
] as const;
type Field = (typeof FIELDS)[number][0];
type Draft = Record<Field, string> & { days: Kind; note: string; key: string };

/** A pass of any length for one person. Picking a colour fills in what that pass gives; every number can be changed. */
export function GivePass({ id, name, like, has }: { id: string; name: string; like: Like[]; has: boolean }) {
  const start = (days: Kind) => {
    const p = like.find((x) => x.days === days);
    return { days, lasts: String(days), liveHours: String(p?.liveHours ?? ""), practices: String(p?.practices ?? "") };
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState("");
  const number = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t) : Number.NaN);
  const parsed =
    draft &&
    GivePassInput.safeParse({
      ...draft,
      lasts: number(draft.lasts),
      liveHours: number(draft.liveHours),
      practices: number(draft.practices),
    });
  const problems = new Map(
    parsed && !parsed.success ? parsed.error.issues.map((i) => [String(i.path[0]), i.message]) : [],
  );
  const [left, setLeft] = useState<Partial<Record<Field, true>>>({});
  const set = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch });
  return (
    <>
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          setSaid("");
          setTried(false);
          setLeft({});
          // One key for each time the box is opened, so a second press gives nothing twice.
          setDraft({ ...start(30), note: "", key: crypto.randomUUID() });
        }}
      >
        {has ? "Give another pass" : "Give a pass"}
      </Button>
      <span className="ad-result" role="status" aria-live="polite">
        {said}
      </span>
      <AdminDialog
        open={draft !== null}
        title={`Give ${name} a pass`}
        body="It starts now and they pay nothing. No email is sent. They see it the next time they open Recall."
        confirmLabel="Give the pass"
        pendingLabel="Giving the pass…"
        onClose={() => setDraft(null)}
        onConfirm={async () => {
          setTried(true);
          if (!parsed?.success) return { ok: false, error: "Fix the numbers first." };
          const r = await giveRecallPassAction(id, parsed.data);
          if (r.ok) setSaid(r.message ?? "");
          return r;
        }}
      >
        {draft && (
          <>
            <fieldset className="adr-tiers">
              <legend>Which pass</legend>
              {KINDS.map((d) => (
                <label key={d} data-tier={passTier(d)?.toLowerCase()}>
                  <input
                    type="radio"
                    name="tier"
                    className="sp-visually-hidden"
                    checked={draft.days === d}
                    onChange={() => set(start(d))}
                  />
                  <b>
                    {passTier(d)}
                    <Check size={16} aria-hidden="true" />
                  </b>
                  <small>{passDays(d)}</small>
                </label>
              ))}
            </fieldset>
            <div className="adr-three">
              {FIELDS.map(([f, label, placeholder]) => {
                const problem = (tried || left[f]) && problems.get(f);
                return (
                  <div className="sp-field" key={f}>
                    <label htmlFor={`give-${f}`}>{label}</label>
                    <input
                      id={`give-${f}`}
                      className="sp-input"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder={placeholder}
                      value={draft[f]}
                      onChange={(e) => set({ [f]: e.target.value })}
                      onBlur={() => setLeft((l) => ({ ...l, [f]: true }))}
                      aria-invalid={!!problem || undefined}
                      aria-describedby={problem ? `give-${f}-problem` : undefined}
                    />
                    {problem && (
                      <p className="ad-problem" id={`give-${f}-problem`}>
                        {problem}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="sp-field">
              <label htmlFor="give-note">Why (only admins see this)</label>
              <input
                id="give-note"
                className="sp-input"
                maxLength={200}
                autoComplete="off"
                placeholder="Early tester"
                value={draft.note}
                onChange={(e) => set({ note: e.target.value })}
              />
            </div>
          </>
        )}
      </AdminDialog>
    </>
  );
}
