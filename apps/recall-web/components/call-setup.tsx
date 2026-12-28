"use client";

import { type Call, CallInput, type CallKind, type SavedCv } from "@dosinex/recall";
import { Play, Radio } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { startCall } from "@/lib/actions";
import { BY_STARTING, notShared, useBegin } from "@/lib/begin";
import type { Hear } from "@/lib/call";
import { fieldErrors } from "@/lib/fields";
import { CvPick } from "./cv-pick";
import { useFeedback } from "./feedback";
import { Refused } from "./pass";
import { Field, Segments, Spinner, useJob } from "./ui";

const KINDS: [CallKind, string][] = [
  ["interview", "Interview"],
  ["other", "Meeting"],
];
export const SMALL_DOWNLOAD =
  "On this account the sound is turned into words on this device. The first time downloads about 170 MB, so use Wi-Fi if you can.";

/** One press starts the call and the listening. `cvs` is null when choosing one is switched off. */
export function CallSetup({
  voice,
  see,
  cvs,
  cv,
}: {
  voice: boolean;
  /** Screenshots are on offer. */
  see: boolean;
  cvs: SavedCv[] | null;
  /** The one they came here to use. */
  cv: string | null;
}) {
  const router = useRouter();
  const { busy, run } = useJob();
  const { asks, usual, begin } = useBegin({ voice, see });
  const [asking, setAsking] = useState(false);
  const [v, setV] = useState({
    kind: "interview" as CallKind,
    title: "",
    company: "",
    about: "",
    cvId: cv ?? cvs?.find((c) => c.next)?.id ?? null,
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
  const open = async (how: Hear) => {
    if (asking || busy) return;
    key.current ||= crypto.randomUUID();
    const whole = { ...v, allowed: true, key: key.current };
    const bad = fieldErrors(CallInput, whole);
    if (bad) return setErrors(bad);
    setErrors({});
    setAsking(true);
    const opened = await begin(
      how,
      () =>
        new Promise<Call | null>((done) =>
          run(
            () => startCall(whole as CallInput),
            done,
            (r) => {
              setPass(r.code === "NEED_PASS");
              setErrors(r.fields ?? { form: r.message });
              done(null);
            },
          ),
        ),
    );
    setAsking(false);
    if (opened === "not shared") setErrors({ form: notShared() });
    else if (opened) router.push(`/live/${opened.id}`);
  };
  const interview = v.kind === "interview";
  const waiting = busy || asking;
  return (
    <form
      className="card stack startcall"
      aria-label="Start a call"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void open(usual);
      }}
    >
      {errors.form && <Refused message={errors.form} pass={pass} />}
      <Segments label="Kind of call" hidden value={v.kind} options={KINDS} onChange={(kind) => put({ kind })} />
      <div className="sidebyside">
        <Field
          label={interview ? "Job title" : "What it is about"}
          name="title"
          placeholder={interview ? "Backend engineer" : "Project update"}
          value={v.title}
          max={160}
          onChange={(title) => put({ title })}
          error={errors.title}
        />
        <Field
          label={interview ? "Company" : "Who with"}
          name="company"
          placeholder="Harbour Pay"
          value={v.company}
          max={160}
          onChange={(company) => put({ company })}
          error={errors.company}
        />
      </div>
      {cvs && <CvPick cvs={cvs} value={v.cvId} onChange={(cvId) => put({ cvId })} error={errors.cvId} />}
      <Field
        label={interview ? "Job advert (optional)" : "Notes for the call (optional)"}
        name="about"
        area
        rows={3}
        placeholder={
          interview ? "Paste the advert so answers match the job" : "Anything worth knowing: the goal, names, numbers"
        }
        value={v.about}
        max={20_000}
        onChange={(about) => put({ about })}
        error={errors.about}
      />
      <div className="stack tight">
        <div className="btns">
          <button className="btn primary big" type="submit" disabled={waiting}>
            {waiting ? <Spinner /> : <Radio size={19} aria-hidden />} {waiting ? "Starting" : "Start call"}
          </button>
          {asks && (
            <button
              type="button"
              className="linkish"
              disabled={waiting}
              onClick={() => void open(usual === "mic" ? "share" : "mic")}
            >
              {usual === "mic" ? "Share my call instead" : "My call is on speaker"}
            </button>
          )}
        </div>
        <p className="mut small">
          {BY_STARTING}
          {asks &&
            (usual === "mic"
              ? " Keep the call on speaker, so both voices are heard."
              : " Your browser asks what to share: pick the tab or screen with your call.")}
          {!voice && ` ${SMALL_DOWNLOAD}`}
        </p>
      </div>
    </form>
  );
}

/** A made-up interviewer, to see what a call is like. It listens to nothing and uses no live time. */
export function SampleCall() {
  const router = useRouter();
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const { begin } = useBegin({ voice: false, see: false });
  const key = useRef("");
  return (
    <section className="plain row" aria-labelledby="sample">
      <div>
        <h2 id="sample">Sample call</h2>
        <p className="mut small">Practise with a made-up interviewer.</p>
      </div>
      <button
        type="button"
        className="btn"
        aria-label="Play the sample call"
        disabled={busy}
        onClick={async () => {
          key.current ||= crypto.randomUUID();
          const input = CallInput.parse({
            key: key.current,
            kind: "interview",
            title: "Sample call",
            allowed: true,
            sample: true,
          });
          const c = await begin(
            "sample",
            () =>
              new Promise<Call | null>((done) =>
                run(
                  () => startCall(input),
                  done,
                  (r) => {
                    toast(r.message, true);
                    done(null);
                  },
                ),
              ),
          );
          if (c && c !== "not shared") router.push(`/live/${c.id}`);
        }}
      >
        {busy ? <Spinner /> : <Play size={17} aria-hidden />} Play
      </button>
    </section>
  );
}
