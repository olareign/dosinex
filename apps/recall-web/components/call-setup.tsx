"use client";

import { CALL_KIND, CallInput, type CallKind, type SavedCv } from "@dosinex/recall";
import { Radio } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { startCall } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { justOpened } from "@/lib/opened";
import { CvPick } from "./cv-pick";
import { Refused } from "./pass";
import { Field, Segments, Spinner, useJob } from "./ui";

/** Said before listening starts, since on a phone it starts by itself. */
export const WHERE_SOUND_GOES =
  "The sound goes to a speech service that turns it into words. Recall does not keep the sound.";

/** `cvs` is null when choosing one is switched off. `cv`: the one they came here to use. */
export function CallSetup({ voice, cvs, cv }: { voice: boolean; cvs: SavedCv[] | null; cv: string | null }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const [v, setV] = useState({
    kind: "interview" as CallKind,
    title: "",
    company: "",
    about: "",
    cvId: cv,
    allowed: false as boolean,
  });
  const [pass, setPass] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // One key for one set of answers: pressing twice, or retrying after a lost reply, makes one call.
  const key = useRef("");
  const put = (part: Partial<typeof v>) => {
    key.current = "";
    setV((x) => ({ ...x, ...part }));
    setErrors({});
  };
  const open = (input: object) => {
    key.current ||= crypto.randomUUID();
    const whole = { ...input, key: key.current };
    const bad = fieldErrors(CallInput, whole);
    if (bad) return setErrors(bad);
    run(
      () => startCall(whole as CallInput),
      (c) => {
        justOpened(c.id);
        router.push(`/live/${c.id}`);
      },
      (r) => {
        setPass(r.code === "NEED_PASS");
        setErrors(r.fields ?? { form: r.message });
      },
    );
  };
  const interview = v.kind === "interview";
  return (
    <form
      className="card stack wide"
      aria-label="Start a live call"
      onSubmit={(e) => {
        e.preventDefault();
        open(v);
      }}
    >
      {errors.form && <Refused message={errors.form} pass={pass} />}
      <Segments
        label="What kind of call"
        value={v.kind}
        options={Object.entries(CALL_KIND) as [CallKind, string][]}
        onChange={(kind) => put({ kind })}
      />
      <Field
        label={interview ? "Job title" : "What is it about"}
        name="title"
        placeholder={interview ? "Backend engineer" : "Project update with the client"}
        value={v.title}
        max={160}
        onChange={(title) => put({ title })}
        error={errors.title}
      />
      <Field
        label={interview ? "Company (optional)" : "Who with (optional)"}
        name="company"
        placeholder="Harbour Pay"
        value={v.company}
        max={160}
        onChange={(company) => put({ company })}
        error={errors.company}
      />
      {cvs && <CvPick cvs={cvs} value={v.cvId} onChange={(cvId) => put({ cvId })} error={errors.cvId} />}
      <Field
        label={interview ? "Job description (optional)" : "Notes for the call (optional)"}
        name="about"
        area
        rows={4}
        placeholder={
          interview ? "Paste the advert, so the help fits the job" : "Anything worth knowing: the goal, names, numbers"
        }
        value={v.about}
        max={20_000}
        onChange={(about) => put({ about })}
        error={errors.about}
      />
      <div>
        <label className="check">
          <input
            type="checkbox"
            name="allowed"
            checked={v.allowed}
            onChange={(e) => put({ allowed: e.target.checked })}
            aria-invalid={errors.allowed ? true : undefined}
            aria-describedby={errors.allowed ? "allowed-e" : undefined}
          />
          <span>I have checked that notes and AI help are allowed on this call</span>
        </label>
        {errors.allowed && (
          <p className="err" id="allowed-e">
            {errors.allowed}
          </p>
        )}
      </div>
      {voice && <p className="mut small">{WHERE_SOUND_GOES}</p>}
      <div className="btns">
        <button className="btn primary" type="submit" disabled={busy} style={{ minHeight: 50 }}>
          {busy ? <Spinner /> : <Radio size={18} aria-hidden />} {busy ? "Getting ready" : "Go to the call screen"}
        </button>
        <button
          className="btn"
          type="button"
          disabled={busy}
          style={{ minHeight: 50 }}
          onClick={() => {
            key.current = "";
            open({ kind: "interview", title: "Sample call", allowed: true, sample: true });
          }}
        >
          Try a sample call
        </button>
      </div>
    </form>
  );
}
