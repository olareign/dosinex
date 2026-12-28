"use client";

import { passTier } from "@dosinex/recall";
import {
  ANSWER_CHOICE,
  ANSWER_CHOICES,
  answerCentsAnHour,
  type AnswerChoice,
  type RecallSettings,
} from "@dosinex/recall/admin";
import { useState } from "react";
import { saveRecallSettingsAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Which AI writes the answers on live calls, with what each choice costs. The people on calls never see this. */
export function AnswerForm({ saved, version }: { saved: RecallSettings; version: number }) {
  const [choice, setChoice] = useState<AnswerChoice>(saved.answers);
  const [open, setOpen] = useState(false);
  const pass = saved.passes[0];
  const tier = pass ? passTier(pass.days) : null;
  const changed = choice !== saved.answers;
  return (
    <>
      <form
        className="adr-ai"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) setOpen(true);
        }}
      >
        <div className="adr-choice adr-choice-head" aria-hidden>
          <i />
          <span>Choice</span>
          <span>Speed</span>
          <span>One hour of calls</span>
          <span>{pass && `A full ${tier} pass`}</span>
        </div>
        <fieldset>
          <legend className="sp-visually-hidden">AI for live answers</legend>
          {ANSWER_CHOICES.map((c) => {
            const { label, about, start } = ANSWER_CHOICE[c];
            const hour = answerCentsAnHour(c);
            return (
              <label key={c} className="adr-choice">
                <input type="radio" name="answers" value={c} checked={choice === c} onChange={() => setChoice(c)} />
                <span>
                  <b>
                    {label}
                    {saved.answers === c && <em>In use</em>}
                  </b>
                  <small>{about}</small>
                </span>
                <span data-label="Speed">{start}</span>
                <span data-label="One hour of calls">{dollars(hour)}</span>
                <span data-label={`A full ${tier} pass`}>{pass && dollars(hour * pass.liveHours)}</span>
              </label>
            );
          })}
        </fieldset>
        <p className="ad-note">
          Costs are what the AI service charges, for about 50 answers an hour. Listening is extra.
          {pass && ` ${tier} has ${pass.liveHours} live hours and sells at $${pass.usdCents / 100}.`}
        </p>
        <Button type="submit" variant="primary" disabled={!changed}>
          Save choice
        </Button>
      </form>
      <AdminDialog
        open={open}
        title={`Use ${ANSWER_CHOICE[choice].label} for live answers?`}
        body={`${ANSWER_CHOICE[choice].about} About ${dollars(answerCentsAnHour(choice))} for an hour of calls, instead of ${dollars(answerCentsAnHour(saved.answers))}.`}
        confirmLabel="Save"
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => saveRecallSettingsAction({ ...saved, answers: choice }, version, code)}
      />
    </>
  );
}
