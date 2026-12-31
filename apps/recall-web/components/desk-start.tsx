"use client";

import { type Call, CALL_KIND, CallInput, type CallKind, type PlannedCall } from "@dosinex/recall";
import { Mic, Radio } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { openCall, startCall } from "@/lib/actions";
import { notShared, useBegin } from "@/lib/begin";
import { Refused } from "./pass";
import { Spinner, useJob } from "./ui";

/**
 * The desktop app's two choices. Start a call opens the cue card straight away, with the planned call, or the last call's job and CV.
 * Practice goes to its short set-up.
 */
export function DeskStart({
  live,
  practice,
  planned,
  cvId,
  last,
  voice,
}: {
  /** Online listening for this account. */
  voice: boolean;
  live: boolean;
  practice: boolean;
  planned: PlannedCall | null;
  cvId: string | null;
  /** The last call's job, so a new call carries on with it. Never its company, which may not be this interview's. */
  last: { kind: CallKind; title: string } | null;
}) {
  const router = useRouter();
  const { busy, run } = useJob();
  const { usual, begin } = useBegin({ voice, see: false });
  const [error, setError] = useState<{ message: string; pass: boolean } | null>(null);
  const key = useRef("");
  const start = async () => {
    setError(null);
    key.current ||= crypto.randomUUID();
    const input = CallInput.parse({
      key: key.current,
      kind: last?.kind ?? "interview",
      title: last?.title || CALL_KIND.interview,
      // Never the last call's company: the AI would name it as if it were this interview.
      company: "",
      allowed: true,
      cvId,
    });
    const c = await begin(
      usual,
      () =>
        new Promise<Call | null>((done) =>
          run(
            () => (planned ? openCall(planned.id) : startCall(input)),
            (made) => done(made as Call),
            (r) => {
              setError({ message: r.message, pass: r.code === "NEED_PASS" });
              done(null);
            },
          ),
        ),
    );
    if (c === "not shared") setError({ message: notShared(), pass: false });
    else if (c) router.push(`/live/${c.id}`);
  };
  return (
    <>
      {error && <Refused message={error.message} pass={error.pass} />}
      <div className="deskchoices">
        <button type="button" className="deskchoice" disabled={!live || busy} onClick={start}>
          <span className="ic go">{busy ? <Spinner /> : <Radio size={22} aria-hidden />}</span>
          <b>Start a call</b>
          <span className="mut">
            {live
              ? "Recall listens to your call and shows your answers on the cue card."
              : "Live calls are paused for now. They will open again soon."}
          </span>
        </button>
        <button
          type="button"
          className="deskchoice"
          disabled={!practice || busy}
          onClick={() => router.push("/practice")}
        >
          <span className="ic">
            <Mic size={22} aria-hidden />
          </span>
          <b>Practice a call</b>
          <span className="mut">
            {practice
              ? "A made-up interviewer asks questions out loud, and you get feedback on each answer."
              : "New practices are paused for now."}
          </span>
        </button>
      </div>
    </>
  );
}
