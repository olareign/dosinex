"use client";

import { useState } from "react";
import { answerConnect } from "@/lib/actions";
import { Spinner, useJob } from "./ui";

/** Allow or not. Both answers go back to the AI app through this browser. */
export function ConnectAnswer({ ask, name }: { ask: string; name: string }) {
  const { busy, run } = useJob();
  const [said, setSaid] = useState<boolean | null>(null);
  const [left, setLeft] = useState(false);
  const [problem, setProblem] = useState("");
  const answer = (allow: boolean) => {
    setSaid(allow);
    setProblem("");
    run(
      () => answerConnect(ask, allow),
      ({ go }) => {
        setLeft(true);
        window.location.assign(go);
      },
      (r) => setProblem(r.message),
    );
  };
  const waiting = busy || left;
  return (
    <div className="stack">
      {problem && (
        <p className="note badn" role="alert">
          {problem}
        </p>
      )}
      <div className="btns">
        <button type="button" className="btn" disabled={waiting} onClick={() => answer(false)}>
          {waiting && said === false && <Spinner />} Do not allow
        </button>
        <button type="button" className="btn primary" disabled={waiting} onClick={() => answer(true)}>
          {waiting && said === true && <Spinner />} Allow {name}
        </button>
      </div>
      {left && (
        <p className="mut small" role="status">
          Taking you back to your AI app. You can close this page if it stays open.
        </p>
      )}
    </div>
  );
}
