"use client";

import {
  ANSWER_CHOICE,
  describeRecallChanges,
  EFFORT_NAME,
  EFFORTS,
  type Effort,
  type RecallSettings,
  SPEED_ABOUT,
  SPEED_CAP,
  SPEED_NAME,
  SPEEDS,
  SpeedSettings,
} from "@dosinex/recall/admin";
import { useState } from "react";
import { saveRecallSettingsAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

/**
 * The speeds people pick on the desktop card: Fast, Balanced and Deep. People only ever see those names. They change
 * only how hard the AI chosen above thinks, never the AI. Here the admin sets that, a limit, where a call starts, and
 * whether the card offers speeds at all.
 */
export function SpeedForm({ saved, version }: { saved: RecallSettings; version: number }) {
  const [draft, setDraft] = useState<SpeedSettings>(saved.speeds);
  const [open, setOpen] = useState(false);
  const next = { ...saved, speeds: draft };
  const checked = SpeedSettings.safeParse(draft);
  const problem = checked.success ? "" : (checked.error.issues[0]?.message ?? "Check the speeds.");
  const changes = checked.success ? describeRecallChanges(saved, next) : [];
  const set = (change: Partial<SpeedSettings>) => setDraft((d) => ({ ...d, ...change }));
  return (
    <section className="adr-speeds" aria-labelledby="speeds-title">
      <div className="adr-speeds-head">
        <div>
          <h2 id="speeds-title">Speeds on the desktop card</h2>
          <p className="ad-note">
            People pick Fast, Balanced or Deep during a call and see only these names. Each speed uses{" "}
            {ANSWER_CHOICE[saved.answers].label}, the choice above, and only thinks for longer. More thinking takes a
            little longer and costs more. When the speeds are hidden, every answer runs as Fast.
          </p>
        </div>
        <label className="adr-speeds-show">
          <span>Show speeds on the card</span>
          <input
            type="checkbox"
            role="switch"
            className="ad-switch"
            checked={draft.shown}
            onChange={(e) => set({ shown: e.target.checked })}
          />
        </label>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (changes.length) setOpen(true);
        }}
      >
        <fieldset className="adr-speeds-list" disabled={!draft.shown}>
          <legend className="sp-visually-hidden">What each speed uses</legend>
          {SPEEDS.map((speed) => (
            <div className="adr-line adr-speed" key={speed}>
              <span>
                <b>{SPEED_NAME[speed]}</b>
                <small>{SPEED_ABOUT[speed]}</small>
              </span>
              <select
                className="sp-input"
                aria-label={`How hard ${SPEED_NAME[speed]} thinks`}
                value={draft[speed].effort}
                onChange={(e) => set({ [speed]: { ...draft[speed], effort: e.target.value as Effort } })}
              >
                {EFFORTS.map((effort) => (
                  <option key={effort} value={effort}>
                    {EFFORT_NAME[effort]}
                  </option>
                ))}
              </select>
              <input
                className="sp-input"
                type="number"
                inputMode="numeric"
                min={SPEED_CAP.least}
                max={SPEED_CAP.most}
                step={500}
                placeholder="Usual limit"
                aria-label={`Most that ${SPEED_NAME[speed]} may write, thinking included`}
                value={draft[speed].cap ?? ""}
                onChange={(e) =>
                  set({ [speed]: { ...draft[speed], cap: e.target.value === "" ? null : Number(e.target.value) } })
                }
              />
            </div>
          ))}
          <div className="adr-line">
            <span>
              <b>A call starts on</b>
              <small>People can change it at any time during the call.</small>
            </span>
            <select
              className="sp-input"
              aria-label="The speed a call starts on"
              value={draft.start}
              onChange={(e) => set({ start: e.target.value as SpeedSettings["start"] })}
            >
              {SPEEDS.map((speed) => (
                <option key={speed} value={speed}>
                  {SPEED_NAME[speed]}
                </option>
              ))}
            </select>
          </div>
        </fieldset>
        {problem && (
          <p className="adr-speeds-problem" role="alert">
            {problem}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!changes.length}>
          Save speeds
        </Button>
      </form>
      <AdminDialog
        open={open}
        title="Save the speeds?"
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
