"use client";

import {
  type Call,
  CALL_KIND,
  type CallKind,
  GapInput,
  MoveCallInput,
  PlanCallInput,
  type SavedCv,
} from "@dosinex/recall";
import { CalendarPlus, Check, Mic, Radio, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { deleteCall, fillGap, moveCall, openCall, planCall, practiseCall } from "@/lib/actions";
import { BY_STARTING, NOT_SHARED, useBegin } from "@/lib/begin";
import type { Hear } from "@/lib/call";
import { fieldErrors } from "@/lib/fields";
import { SMALL_DOWNLOAD } from "./call-setup";
import { CvPick } from "./cv-pick";
import { useFeedback } from "./feedback";
import { Modal } from "./modal";
import { Refused } from "./pass";
import { When } from "./stage";
import { Field, Segments, Spinner, useJob } from "./ui";

/** What a date and time box holds, in the person's own time zone. */
const toBox = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const fromBox = (v: string) => (Number.isNaN(Date.parse(v)) ? "" : new Date(v).toISOString());

/** Writes down a call that is still ahead. */
export function PlanCall({ lead, cvs }: { lead?: boolean; cvs: SavedCv[] | null }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <button type="button" className={`btn ${lead ? "lead" : ""}`} onClick={() => setShown(true)}>
        <CalendarPlus size={18} aria-hidden /> Add a call
      </button>
      {shown && (
        <Modal title="Add a call" onClose={() => setShown(false)}>
          <PlanForm cvs={cvs} />
        </Modal>
      )}
    </>
  );
}
function PlanForm({ cvs }: { cvs: SavedCv[] | null }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const [v, setV] = useState({
    kind: "interview" as CallKind,
    title: "",
    company: "",
    about: "",
    at: "",
    cvId: cvs?.find((c) => c.next)?.id ?? null,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // One key for one set of answers: pressing twice, or retrying after a lost reply, makes one call.
  const key = useRef("");
  const put = (part: Partial<typeof v>) => {
    key.current = "";
    setV((x) => ({ ...x, ...part }));
    setErrors({});
  };
  const interview = v.kind === "interview";
  return (
    <form
      className="stack"
      aria-label="Add a call"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        key.current ||= crypto.randomUUID();
        const input = { ...v, at: fromBox(v.at), key: key.current };
        const bad = fieldErrors(PlanCallInput, input);
        if (bad) return setErrors(bad);
        run(
          () => planCall(input),
          (c) => router.push(`/live/${c.id}`),
          (r) => setErrors(r.fields ?? { form: r.message }),
        );
      }}
    >
      {errors.form && <Refused message={errors.form} pass={false} />}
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
      <Field
        label="Day and time"
        name="at"
        type="datetime-local"
        placeholder="Choose the day and time"
        value={v.at}
        onChange={(at) => put({ at })}
        error={errors.at}
      />
      {cvs && <CvPick cvs={cvs} value={v.cvId} onChange={(cvId) => put({ cvId })} error={errors.cvId} />}
      <Field
        label={interview ? "Job advert (optional)" : "Notes for the call (optional)"}
        name="about"
        area
        rows={4}
        placeholder={
          interview
            ? "Paste the advert, so the questions fit the job"
            : "Anything worth knowing: the goal, names, numbers"
        }
        value={v.about}
        max={20_000}
        onChange={(about) => put({ about })}
        error={errors.about}
      />
      <button className="btn primary" type="submit" disabled={busy} style={{ minHeight: 50 }}>
        {busy && <Spinner />}{" "}
        {busy ? (interview ? "Working out what they may ask" : "Adding the call") : "Add the call"}
      </button>
    </form>
  );
}

/** The person's own answer to a question they had nothing for. */
export function FillGap({ question }: { question: string }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const [shown, setShown] = useState(false);
  const [v, setV] = useState({ title: "", body: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (part: Partial<typeof v>) => {
    setV((x) => ({ ...x, ...part }));
    setErrors({});
  };
  return (
    <>
      <button type="button" className="btn" onClick={() => setShown(true)} aria-label={`Add a story for: ${question}`}>
        Add a story
      </button>
      {shown && (
        <Modal title={question} onClose={() => setShown(false)}>
          <form
            className="stack"
            aria-label="Add a story"
            onSubmit={(e) => {
              e.preventDefault();
              const input = { ...v, question };
              const bad = fieldErrors(GapInput, input);
              if (bad) return setErrors(bad);
              run(
                () => fillGap(input),
                () => {
                  setShown(false);
                  toast("Saved to your stories");
                },
                (r) => setErrors(r.fields ?? { form: r.message }),
              );
            }}
          >
            {errors.form && <Refused message={errors.form} pass={false} />}
            <Field
              label="Your answer, in your own words"
              name="body"
              area
              rows={6}
              placeholder="What was going on, what you did, and what changed because of it"
              value={v.body}
              max={4000}
              onChange={(body) => put({ body })}
              error={errors.body}
            />
            <Field
              label="A short name for it"
              name="title"
              placeholder="The week we changed supplier"
              value={v.title}
              max={200}
              onChange={(title) => put({ title })}
              error={errors.title}
            />
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? <Spinner /> : <Check size={17} aria-hidden />} Save the story
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function PractiseCall({ id, children }: { id: string; children: ReactNode }) {
  const router = useRouter();
  const { busy, run } = useJob();
  return (
    <button
      type="button"
      className="btn"
      disabled={busy}
      onClick={() =>
        run(
          () => practiseCall(id),
          (p) => router.push(`/practice/${p.id}`),
        )
      }
    >
      {busy ? <Spinner /> : <Mic size={17} aria-hidden />} {children}
    </button>
  );
}

/** A call that is still ahead: start it, or get ready for it. */
export function PlannedView({
  call,
  voice,
  see,
  started,
}: {
  call: Call;
  voice: boolean;
  see: boolean;
  started: (c: Call) => void;
}) {
  const router = useRouter();
  const { busy, run } = useJob();
  const { confirm, toast } = useFeedback();
  const { asks, usual, begin } = useBegin({ voice, see });
  const [refused, setRefused] = useState<{ message: string; pass: boolean } | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const start = async (how: Hear) => {
    setRefused(null);
    const c = await begin(
      how,
      () =>
        new Promise<Call | null>((done) =>
          run(
            () => openCall(call.id),
            done,
            (r) => {
              setRefused({ message: r.message, pass: r.code === "NEED_PASS" });
              done(null);
            },
          ),
        ),
    );
    if (c === "not shared") setRefused({ message: NOT_SHARED, pass: false });
    else if (c) started(c);
  };
  const ready = call.likely.filter((q) => q.item).length;
  const remove = async () => {
    const yes = await confirm({
      title: "Delete this call?",
      body: "It goes from your calls, with the questions Recall worked out for it. Your stories stay.",
      yes: "Delete call",
      danger: true,
    });
    if (yes)
      run(
        () => deleteCall(call.id),
        () => {
          toast("Call deleted");
          router.push("/live");
        },
      );
  };
  return (
    <div className="stack wide">
      <div className="head" style={{ marginBottom: 0 }}>
        <h1 className="wrap">
          {call.title}
          {call.company && ` with ${call.company}`}
        </h1>
        <p className="mut">
          Your call is <When at={call.plannedFor!} />
        </p>
      </div>
      <section className="card stack" aria-labelledby="begin">
        <h2 id="begin">When the call starts</h2>
        {refused && <Refused {...refused} />}
        <div className="btns">
          <button
            type="button"
            className="btn primary"
            style={{ minHeight: 50 }}
            disabled={busy}
            onClick={() => void start(usual)}
          >
            {busy ? <Spinner /> : <Radio size={18} aria-hidden />} Start call
          </button>
          {asks && (
            <button
              type="button"
              className="linkish"
              disabled={busy}
              onClick={() => void start(usual === "mic" ? "share" : "mic")}
            >
              {usual === "mic" ? "Share my call instead" : "My call is on speaker"}
            </button>
          )}
        </div>
        <p className="mut small">
          {BY_STARTING}
          {!voice && ` ${SMALL_DOWNLOAD}`}
        </p>
      </section>
      {call.likely.length > 0 && (
        <section className="card stack" id="ready" aria-labelledby="likely">
          <div className="row">
            <div>
              <h2 id="likely">What they are likely to ask</h2>
              <p className="mut small">
                You have a story ready for {ready} of {call.likely.length}.
              </p>
            </div>
            <PractiseCall id={call.id}>Practise these</PractiseCall>
          </div>
          <ul className="rows likely">
            {call.likely.map((q) => (
              <li key={q.question} className="row">
                <div>
                  <h3 className="wrap">{q.question}</h3>
                  {q.item && <p className="mut small wrap">Your story “{q.item.title}”</p>}
                </div>
                {q.item ? <span className="chip okc">Ready</span> : <FillGap question={q.question} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="btns">
        <button type="button" className="btn" onClick={() => setMoving(toBox(new Date(call.plannedFor!)))}>
          Change the time
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void remove()}>
          <Trash2 size={17} aria-hidden /> Delete this call
        </button>
      </div>
      {moving !== null && (
        <Modal title="Change the time" onClose={() => setMoving(null)}>
          <MoveForm id={call.id} first={moving} done={() => setMoving(null)} />
        </Modal>
      )}
    </div>
  );
}
function MoveForm({ id, first, done }: { id: string; first: string; done: () => void }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const [at, setAt] = useState(first);
  const [error, setError] = useState("");
  return (
    <form
      className="stack"
      aria-label="Change the time"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const bad = fieldErrors(MoveCallInput, { at: fromBox(at) });
        if (bad) return setError(bad.at ?? "Choose the day and time");
        run(
          () => moveCall(id, fromBox(at)),
          () => {
            toast("Time changed");
            done();
            router.refresh();
          },
          (r) => setError(r.message),
        );
      }}
    >
      <Field
        label="Day and time"
        name="at"
        type="datetime-local"
        placeholder="Choose the day and time"
        value={at}
        onChange={(v) => {
          setAt(v);
          setError("");
        }}
        error={error}
      />
      <button className="btn primary" type="submit" disabled={busy}>
        {busy && <Spinner />} Save the time
      </button>
    </form>
  );
}
