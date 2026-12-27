"use client";

import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { joinHours } from "@/lib/actions";
import { SignInForm, SignUpForm } from "./door-forms";
import { Modal } from "./modal";
import { Spinner, useJob } from "./ui";

/** Accept, then sign in or join if needed. The hours are theirs as soon as that is done, with nothing more to press. */
export function AcceptHours({
  token,
  hours,
  dosinex,
  me,
  why,
}: {
  token: string;
  hours: number;
  dosinex: string;
  me: { name: string; email: string } | null;
  why?: string;
}) {
  const [box, setBox] = useState<"in" | "up" | null>(null);
  const [wrong, setWrong] = useState(why ?? "");
  const { busy, run } = useJob();
  const text = `Accept ${hours} ${hours === 1 ? "hour" : "hours"}`;
  return (
    <>
      {wrong && (
        <p className="note badn" role="alert">
          <CircleAlert size={18} aria-hidden />
          <span>{wrong}</span>
        </p>
      )}
      <button
        type="button"
        className="btn primary"
        disabled={busy}
        onClick={() =>
          me
            ? run(
                () => joinHours(token),
                undefined,
                (r) => setWrong(r.message),
              )
            : setBox("up")
        }
      >
        {busy && <Spinner />}
        {busy ? "Adding your hours" : text}
      </button>
      <p className="mut small wrap">
        {me ? `They go to ${me.name || "your account"} (${me.email}).` : "You will sign in, or create a free account."}
      </p>
      {box === "up" && (
        <Modal key="up" title="Create your free account" onClose={() => setBox(null)}>
          <SignUpForm dosinex={dosinex} join={token} onSignIn={() => setBox("in")} />
        </Modal>
      )}
      {box === "in" && (
        <Modal key="in" title="Sign in to accept" onClose={() => setBox(null)}>
          <SignInForm dosinex={dosinex} join={token} />
        </Modal>
      )}
    </>
  );
}
