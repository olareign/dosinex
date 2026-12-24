"use client";

import type { OnlineVideo, OnlineVideos, VideoType } from "@dosinex/recall";
import { CloudUpload, Download, Play, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { deleteOnlineVideo, finishKeeping, openOnlineVideo, startKeeping } from "@/lib/actions";
import { sendVideo } from "@/lib/send-video";
import { type Saved, saySize } from "@/lib/shelf";
import { clock } from "@/lib/words";
import { useFeedback } from "./feedback";
import { Day, Spinner, useJob } from "./ui";

const LOST = "The video did not get there. It is still on this device. Check your connection and try again.";

/** Sends a private copy online, only when the person asks. */
export function KeepOnline({ video }: { video: Saved }) {
  const { toast } = useFeedback();
  const [part, setPart] = useState<number | null>(null);
  const stop = useRef<AbortController | null>(null);
  const sending = part !== null;
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!sending) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stay);
    return () => removeEventListener("beforeunload", stay);
  }, [sending]);

  const keep = async () => {
    const now = new AbortController();
    stop.current = now;
    setPart(0);
    try {
      // A browser may name the codecs too: "video/webm;codecs=vp9,opus".
      const type = video.data.type.split(";")[0] as VideoType;
      const { id: key, title, seconds } = video;
      const start = await startKeeping({ key, title, seconds, bytes: video.data.size, type });
      if (!start.ok) return toast(start.message, true);
      const { video: made, upload } = start.data;
      // `slice` gives the same bytes under the plain type, which is the one the address was made for.
      const arrived =
        !upload || (await sendVideo(upload, video.data.slice(0, video.data.size, type), type, setPart, now.signal));
      if (now.signal.aborted) return;
      if (!arrived) return toast(LOST, true);
      const done = await finishKeeping(made.id);
      toast(done.ok ? "Kept online. Only you can open it." : done.message, !done.ok);
    } catch (err) {
      // Next signals a redirect, such as to sign-in, by throwing. That page says what happened.
      const redirecting = String((err as { digest?: unknown } | null)?.digest ?? "").startsWith("NEXT_");
      if (!redirecting && !now.signal.aborted) toast(LOST, true);
    } finally {
      setPart(null);
    }
  };
  if (!sending)
    return (
      <button type="button" className="btn" onClick={() => void keep()}>
        <CloudUpload size={17} aria-hidden /> Keep online
      </button>
    );
  return (
    <button type="button" className="btn" onClick={() => stop.current?.abort()}>
      <X size={17} aria-hidden /> Stop sending, {Math.round(part * 100)}% done
    </button>
  );
}

export function OnlineShelf({ videos: { items, most } }: { videos: OnlineVideos }) {
  if (!items.length) return null;
  return (
    <section className="stack" aria-labelledby="online">
      <div>
        <h2 id="online">Kept online</h2>
        <p className="mut small">
          {items.length} of {most}. Only you can open them, on any device where you sign in.
        </p>
      </div>
      <ul className="videos">
        {items.map((v) => (
          <OnlineCard key={v.id} video={v} />
        ))}
      </ul>
    </section>
  );
}

function OnlineCard({ video }: { video: OnlineVideo }) {
  const { confirm, toast } = useFeedback();
  const { busy, run } = useJob();
  const [watch, setWatch] = useState("");
  const remove = async () => {
    const yes = await confirm({
      title: "Delete the online copy?",
      body: "It cannot be brought back. A copy saved on a device stays there.",
      yes: "Delete online copy",
      danger: true,
    });
    if (yes)
      run(
        () => deleteOnlineVideo(video.id),
        () => toast("Online copy deleted"),
      );
  };
  return (
    <li className="card video">
      {/* The page is cut off from other sites, so storage has to agree to be shown here: that is what crossOrigin asks. */}
      {watch && (
        <video
          src={watch}
          crossOrigin="anonymous"
          controls
          autoPlay
          playsInline
          aria-label={video.title}
          onError={() => {
            setWatch("");
            toast("The video could not be played. Press Watch to try again.", true);
          }}
        />
      )}
      <div className="stack">
        <div>
          <h3 className="wrap">{video.title}</h3>
          <p className="mut small">
            {clock(video.seconds)}, {saySize(video.bytes)}, <Day at={video.createdAt} />
          </p>
        </div>
        <div className="btns">
          {!watch && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                run(
                  () => openOnlineVideo(video.id),
                  (r) => setWatch(r.watch),
                )
              }
            >
              {busy ? <Spinner /> : <Play size={17} aria-hidden />} Watch
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() =>
              run(
                () => openOnlineVideo(video.id),
                (r) => location.assign(r.download),
              )
            }
          >
            <Download size={17} aria-hidden /> Download
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void remove()}>
            <Trash2 size={17} aria-hidden /> Delete
          </button>
        </div>
      </div>
    </li>
  );
}
