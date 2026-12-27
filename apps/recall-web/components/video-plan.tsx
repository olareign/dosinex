"use client";

import { isLong, passName, saySpace, VIDEO_LENGTHS, type VideoAllowance, videoSize } from "@dosinex/recall";
import type { Pass } from "@dosinex/recall/admin";
import { Download, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { countDownload } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { Ring } from "./ring";
import { Spinner, useJob } from "./ui";
import "./share-hours.css";
import "./video-plan.css";

/* What a plan gives for video: how long, how many downloads, how much room online. */

const mb = (bytes: number) => saySpace(bytes / 1e6);
const short = (seconds: number) => (seconds < 60 ? `${seconds} s` : `${seconds / 60} min`);

/** What is left, before anyone records. */
export function VideoUse({ can }: { can: VideoAllowance }) {
  const { downloads, space } = can;
  const used = Math.min(space.usedBytes, space.ofBytes);
  return (
    <section className="card vuse" aria-label="Your video plan">
      <div>
        <Ring total={1} arcs={[{ value: 1, colour: "var(--ac)" }]}>
          {can.minutes}
        </Ring>
        <p>
          <b>{can.minutes} minutes</b>
          <span className="mut small">Longest video</span>
        </p>
      </div>
      <div>
        <Ring
          total={downloads ? Math.max(1, downloads.of) : 1}
          arcs={
            downloads
              ? [
                  { value: downloads.left, colour: "var(--ac)" },
                  { value: downloads.of - downloads.left, colour: "var(--soft)" },
                ]
              : [{ value: 1, colour: "var(--ac)" }]
          }
        >
          {downloads ? downloads.left : <Download size={17} aria-hidden />}
        </Ring>
        <p>
          <b>{downloads ? `${downloads.left} of ${downloads.of}` : "No limit"}</b>
          <span className="mut small">{downloads ? "Downloads left" : "On downloads"}</span>
        </p>
      </div>
      <div>
        <Ring
          total={space.ofBytes}
          arcs={[
            { value: used, colour: "var(--ac)" },
            { value: space.ofBytes - used, colour: "var(--soft)" },
          ]}
        >
          <small>{Math.round((used / space.ofBytes) * 100)}%</small>
        </Ring>
        <p>
          <b>
            {mb(used)} of {mb(space.ofBytes)}
          </b>
          <span className="mut small">Online space used</span>
        </p>
      </div>
    </section>
  );
}

/** The lengths a video can have. Longer ones than the plan allows say which pass opens them. */
export function Lengths({
  value,
  can,
  passes,
  onChange,
}: {
  value: number;
  can: VideoAllowance;
  passes: Pass[];
  onChange: (seconds: number) => void;
}) {
  const [wanted, setWanted] = useState<number | null>(null);
  const most = can.minutes * 60;
  const opener = wanted ? passes.find((p) => p.videoMinutes * 60 >= wanted) : undefined;
  // An admin may set a length between two of these; it is offered too.
  const all = [...new Set([...VIDEO_LENGTHS, most])].sort((a, b) => a - b);
  return (
    <div className="field">
      <span className="label" id="how-long">
        Longest it can be
      </span>
      <div className="lengths" role="radiogroup" aria-labelledby="how-long">
        {all.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={s === value}
            data-locked={s > most || undefined}
            onClick={() => {
              if (s > most) return setWanted(s);
              setWanted(null);
              onChange(s);
            }}
          >
            {short(s)}
            {s > most && <Lock size={13} aria-label="Needs a pass" />}
          </button>
        ))}
      </div>
      {wanted ? (
        <p className="note small" role="status">
          <span>
            {opener
              ? `Videos of ${short(wanted)} come with the ${passName(opener.days)}.`
              : `Videos of ${short(wanted)} are not in a pass right now.`}{" "}
            {opener && <Link href={`/plan?days=${opener.days}`}>See passes</Link>}
          </span>
        </p>
      ) : (
        <p className="mut small">
          {isLong(value) ? "HD" : "Full HD"}, about {mb(videoSize(value, can.space.ofBytes))} at the most.
        </p>
      )}
    </div>
  );
}

/** Counts the video the first time, then hands over the file. */
export function DownloadVideo({
  id,
  url,
  name,
  free,
  left,
  lead,
}: {
  id: string;
  url: string;
  name: string;
  free: boolean;
  left: number;
  lead?: boolean;
}) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const look = `btn ${lead ? "primary" : ""}`;
  const text = (
    <>
      <Download size={17} aria-hidden /> Download
    </>
  );
  if (free)
    return (
      <a className={look} href={url || undefined} download={name}>
        {text}
      </a>
    );
  if (left < 1)
    return (
      <Link className={look} href="/plan">
        <Lock size={17} aria-hidden /> Get more downloads
      </Link>
    );
  return (
    <button
      type="button"
      className={look}
      disabled={busy || !url}
      onClick={() =>
        run(
          () => countDownload(id),
          ({ downloads }) => {
            Object.assign(document.createElement("a"), { href: url, download: name }).click();
            if (downloads) toast(`Downloading. You have ${downloads.left} of ${downloads.of} downloads left.`);
          },
        )
      }
    >
      {busy && <Spinner />}
      {busy ? "Getting it ready" : text}
    </button>
  );
}
