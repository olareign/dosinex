"use client";

import { desktopReturn } from "@dosinex/recall/desktop";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { approveDesktop } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { Modal } from "./modal";
import { Spinner, useJob } from "./ui";

/** Open Recall: a one-use code, handed straight to the app on this computer, and shown in case the browser can't. */
export function DesktopAnswer({ ask, name }: { ask: string; name: string }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const [given, setGiven] = useState<{ code: string; back: string } | null>(null);
  const [problem, setProblem] = useState("");
  const open = () => {
    setProblem("");
    run(
      () => approveDesktop(ask),
      ({ code, state }) => {
        const back = desktopReturn(code, state);
        setGiven({ code, back });
        window.location.assign(back);
      },
      (r) => setProblem(r.message),
    );
  };
  const copy = async () => {
    if (!given) return;
    try {
      await navigator.clipboard.writeText(given.code);
      toast("Code copied. Paste it in the Recall app.");
    } catch {
      toast("The code could not be copied. Type it in the app instead.", true);
    }
  };
  if (given)
    return (
      <div className="stack desk-done">
        <span className="desk-tick" aria-hidden>
          <Check size={26} />
        </span>
        <h1>You're signed in</h1>
        <p className="mut">Signed in as {name}. Go back to the desktop app to carry on.</p>
        <a className="btn primary" href={given.back}>
          Open Recall
        </a>
        <div className="desk-code">
          <p className="mut">Didn't open? Paste this code in the app.</p>
          <div className="row">
            <code aria-label="Your code">{given.code}</code>
            <button type="button" className="btn" onClick={() => void copy()}>
              <Copy size={16} aria-hidden /> Copy
            </button>
          </div>
          <p className="mut small">
            It works once, for 5 minutes, and only in the app on this computer. Never give it to anyone. You can close this
            tab afterwards.
          </p>
        </div>
      </div>
    );
  return (
    <div className="stack">
      <h1>Sign in to the Recall app on this computer?</h1>
      <p className="mut">
        You are signed in as {name}. Press Open Recall only if you just pressed Sign in with your browser in the desktop
        app yourself.
      </p>
      <button type="button" className="btn primary" disabled={busy} onClick={open}>
        {busy && <Spinner />} Open Recall
      </button>
      {problem && (
        <Modal title="That didn't work" onClose={() => setProblem("")}>
          <p className="wrap">{problem}</p>
          <div className="btns">
            <button type="button" className="btn primary" onClick={() => setProblem("")}>
              OK
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
