"use client";

import { type ExtensionAsk, type ExtensionLink, extensionReturn } from "@dosinex/recall/extension";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { approveExtension, endExtension } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { Day, Spinner, useJob } from "./ui";

/** Both answers go back to the extension that asked, which closes this window. */
export function ApproveExtension({ ask, browser }: { ask: ExtensionAsk; browser: string }) {
  const { busy, run } = useJob();
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState(false);
  const leave = (to: string) => {
    setDone(true);
    window.location.assign(to);
  };
  return (
    <>
      {problem && (
        <p className="note badn" role="alert">
          <TriangleAlert size={18} aria-hidden />
          {problem}
        </p>
      )}
      <div className="btns">
        <button
          type="button"
          className="btn"
          disabled={busy || done}
          onClick={() => leave(extensionReturn(ask, { error: "denied" }))}
        >
          Not now
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={busy || done}
          onClick={() => {
            setProblem("");
            run(
              () => approveExtension({ ...ask, browser }),
              (r) => leave(r.goTo),
              (r) => setProblem(r.message),
            );
          }}
        >
          {(busy || done) && <Spinner />} Allow
        </button>
      </div>
      {done && (
        <p className="mut small" role="status">
          Going back to the extension. You can close this window if it stays open.
        </p>
      )}
    </>
  );
}

export function ConnectedBrowser({ link }: { link: ExtensionLink }) {
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  const name = link.browser || "A browser";
  return (
    <li className="row">
      <div>
        <h3 className="wrap">{name}</h3>
        <p className="mut small">
          Connected: <Day at={link.connectedAt} />.{" "}
          {link.lastUsedAt ? (
            <>
              Last used: <Day at={link.lastUsedAt} />.
            </>
          ) : (
            "Not used yet."
          )}
        </p>
      </div>
      <button
        type="button"
        className="btn"
        disabled={busy}
        aria-label={`Disconnect ${name}`}
        onClick={async () => {
          if (
            await confirm({
              title: `Disconnect ${name}?`,
              body: "Its extension stops showing your cues at once. You can connect it again later.",
              yes: "Disconnect",
              danger: true,
            })
          )
            run(
              () => endExtension(link.id),
              () => toast("Disconnected"),
            );
        }}
      >
        {busy && <Spinner />} Disconnect
      </button>
    </li>
  );
}
