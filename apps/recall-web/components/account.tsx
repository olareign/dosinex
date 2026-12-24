"use client";

import type { Share } from "@dosinex/recall";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteAccount, refreshShare, stopShare } from "@/lib/actions";
import { removeVideos } from "@/lib/shelf";
import { useFeedback } from "./feedback";
import { Modal } from "./modal";
import { Day, Spinner, useJob } from "./ui";

export function SharedCv({ share }: { share: Share }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const [stopping, setStopping] = useState(false);
  const [forget, setForget] = useState(false);
  return (
    <li className="stack tight">
      <div>
        <h3 className="wrap">{share.label}</h3>
        <p className="mut small">
          {share.itemCount} {share.itemCount === 1 ? "item" : "items"}. <Day at={share.createdAt} />
        </p>
      </div>
      <div className="btns">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() =>
            run(
              () => refreshShare(share.id),
              (r) =>
                toast(r.added ? `${r.added} new ${r.added === 1 ? "item" : "items"} to check` : "Nothing new in it"),
            )
          }
        >
          {busy && <Spinner />} Read it again
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => setStopping(true)}>
          Stop sharing
        </button>
      </div>
      {stopping && (
        <Modal title="Stop sharing this CV?" onClose={() => setStopping(false)}>
          <div className="stack">
            <p className="mut">Recall will not read it again. Your Dosinex page does not change.</p>
            <label className="check">
              <input type="checkbox" checked={forget} onChange={(e) => setForget(e.target.checked)} />
              Also delete what came from it
            </label>
            <div className="btns">
              <button type="button" className="btn" autoFocus onClick={() => setStopping(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary danger"
                disabled={busy}
                onClick={() =>
                  run(
                    () => stopShare(share.id, forget),
                    () => toast(forget ? "Sharing stopped, and its items are deleted" : "Sharing stopped"),
                  )
                }
              >
                {busy && <Spinner />} Stop sharing
              </button>
            </div>
          </div>
        </Modal>
      )}
    </li>
  );
}

export function CloseAccount({ isDemo, owner }: { isDemo: boolean; owner: string }) {
  const { busy, run } = useJob();
  const { confirm } = useFeedback();
  return (
    <button
      type="button"
      className="btn danger"
      style={{ justifySelf: "start", marginTop: "auto" }}
      disabled={busy}
      onClick={async () => {
        if (
          await confirm({
            title: isDemo ? "Delete this demo?" : "Delete your Recall account?",
            body: "Your memory, practices, answers and cues go for good, with your videos in this browser and online. Your Dosinex account does not change.",
            yes: "Delete everything",
            danger: true,
          })
        )
          run(async () => {
            // The ones in this browser can only go from here. Recall deletes the online ones.
            await removeVideos(owner).catch(() => undefined);
            return deleteAccount();
          });
      }}
    >
      {busy ? <Spinner /> : <Trash2 size={17} aria-hidden />} Delete my Recall account
    </button>
  );
}
