"use client";

import { FOCUS, PracticeInput } from "@dosinex/recall";
import { Mic } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { startPractice } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { speechProblem } from "@/lib/speech";
import { Refused } from "./pass";
import { Field, Segments, Spinner, useJob } from "./ui";

export function PracticeSetup({
  jobs,
  desk = false,
}: {
  jobs: { title: string; company: string }[];
  /** The desktop app's short form: the job, how many questions, and a word on the interviewer's voice. */
  desk?: boolean;
}) {
  const router = useRouter();
  const { busy, run } = useJob();
  const [v, setV] = useState({
    jobTitle: "",
    company: "",
    jobText: "",
    count: "5" as "3" | "5" | "8",
    focus: "mixed" as keyof typeof FOCUS,
  });
  const [pass, setPass] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // One key for one set of answers: pressing twice, or retrying after a lost reply, makes one practice.
  const key = useRef("");
  const put = (part: Partial<typeof v>) => {
    key.current = "";
    setV((x) => ({ ...x, ...part }));
    setErrors({});
  };
  return (
    <form
      className={desk ? "stack" : "card stack wide"}
      onSubmit={(e) => {
        e.preventDefault();
        key.current ||= crypto.randomUUID();
        const input = { ...v, key: key.current };
        const bad = fieldErrors(PracticeInput, input);
        if (bad) return setErrors(bad);
        run(
          () => startPractice(input),
          (p) => router.push(`/practice/${p.id}`),
          (r) => {
            setPass(r.code === "NEED_PASS");
            setErrors(r.fields ?? { form: r.message });
          },
        );
      }}
    >
      {errors.form && <Refused message={errors.form} pass={pass} />}
      {jobs.length > 0 && (
        <div className="field">
          <span className="label">From your CV versions</span>
          <div className="btns">
            {jobs.slice(0, 4).map((j) => (
              <button
                key={`${j.title}${j.company}`}
                type="button"
                className="btn"
                onClick={() => put({ jobTitle: j.title, company: j.company })}
              >
                {j.title}
                {j.company && `, ${j.company}`}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field
        label="Job title"
        name="jobTitle"
        placeholder="Backend engineer"
        value={v.jobTitle}
        max={160}
        onChange={(jobTitle) => put({ jobTitle })}
        error={errors.jobTitle}
      />
      <Field
        label="Company (optional)"
        name="company"
        placeholder="Harbour Pay"
        value={v.company}
        max={160}
        onChange={(company) => put({ company })}
        error={errors.company}
      />
      {!desk && (
        <Field
          label="Job description (optional)"
          name="jobText"
          area
          rows={5}
          placeholder="Paste the advert, so the questions fit the job"
          value={v.jobText}
          max={20_000}
          onChange={(jobText) => put({ jobText })}
          error={errors.jobText}
        />
      )}
      <Segments
        label="How many questions"
        value={v.count}
        options={[
          ["3", "3"],
          ["5", "5"],
          ["8", "8"],
        ]}
        onChange={(count) => put({ count })}
      />
      {!desk && (
        <Segments
          label="What about"
          value={v.focus}
          options={Object.entries(FOCUS) as [keyof typeof FOCUS, string][]}
          onChange={(focus) => put({ focus })}
        />
      )}
      <button className="btn primary" type="submit" disabled={busy} style={{ minHeight: 50 }}>
        {busy ? <Spinner /> : <Mic size={18} aria-hidden />} {busy ? "Writing your questions" : "Start the practice"}
      </button>
      {desk && (
        <p className="mut small">
          A made-up interviewer asks the questions out loud, so turn your sound on. Questions come from your memory and
          CV. This uses 1 practice from your pass.
        </p>
      )}
    </form>
  );
}

/** A moving bar that shows the microphone hears something. Nothing is recorded. */
export function SoundCheck() {
  const [level, setLevel] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const [problem, setProblem] = useState("");
  const end = useRef<(() => void) | null>(null);
  useEffect(() => () => end.current?.(), []);
  const stop = () => {
    end.current?.();
    end.current = null;
    setLevel(null);
  };
  const start = async () => {
    setProblem("");
    setHeard(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const meter = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(meter);
      const data = new Float32Array(meter.fftSize);
      const t = setInterval(() => {
        meter.getFloatTimeDomainData(data);
        const now = Math.min(1, Math.sqrt(data.reduce((s, x) => s + x * x, 0) / data.length) * 6);
        setLevel(now);
        if (now > 0.12) setHeard(true);
      }, 90);
      end.current = () => {
        clearInterval(t);
        stream.getTracks().forEach((x) => x.stop());
        void ctx.close();
      };
      setLevel(0);
    } catch (err) {
      setProblem(speechProblem(err));
    }
  };
  return (
    <section className="card stack" aria-labelledby="sound">
      <h2 id="sound">Check your sound</h2>
      <p className="mut" role="status">
        {level === null
          ? "Say a few words and watch the bar move."
          : heard
            ? "Recall can hear you."
            : "Listening. Say something."}
      </p>
      <div className="meter" aria-hidden>
        <i style={{ width: `${Math.round((level ?? 0) * 100)}%` }} />
      </div>
      {problem && (
        <p className="err" role="alert">
          {problem}
        </p>
      )}
      <button type="button" className="btn" onClick={level === null ? start : stop}>
        <Mic size={17} aria-hidden /> {level === null ? "Check my microphone" : "Done"}
      </button>
    </section>
  );
}
