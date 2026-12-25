"use client";

import type { Speaker } from "@dosinex/recall";
import { ArrowLeftRight, Camera, Check, Mic, Radio, RotateCw, UserRound } from "lucide-react";
import { useEffect, useRef } from "react";
import type { HeardLine } from "@/lib/voices";
import { clock } from "@/lib/words";

/* The call as a chat: the other side on the left, the person on the right, screenshots in between. */

export type Shot = {
  id: string;
  thumb: string;
  /** The line it came after, and when. */
  after: number;
  at: number;
  state: "reading" | "ready" | "failed";
};
type Now = Partial<Record<Speaker, string>>;

const Face = ({ who }: { who: Speaker }) => (
  <span className={`face ${who}`} aria-hidden>
    {who === "me" ? <Mic size={17} /> : who === "them" ? <UserRound size={18} /> : <Radio size={17} />}
  </span>
);
const BARS = [12, 22, 16, 28, 18, 24, 10];
const RINGS = [1, 2, 3, 4, 5, 6];
/** Sound travelling out from the corner of whoever speaks. */
const Rings = ({ side, on }: { side: "them" | "me"; on: boolean }) => (
  <div className={`rings ${side} ${on ? "on" : ""}`} aria-hidden>
    {RINGS.map((n) => (
      <i key={n} style={{ "--n": n } as React.CSSProperties} />
    ))}
  </div>
);
/** Words fade in one by one as they are heard. */
const Words = ({ text }: { text: string }) =>
  text.split(/\s+/).map((w, i) => (
    <span key={i} className="word">
      {w}{" "}
    </span>
  ));

type Entry = { key: string; who: Speaker; at: number } & ({ line: HeardLine } | { live: string } | { shot: Shot });

export function CallChat({
  lines,
  now,
  shots,
  helped,
  other,
  apart,
  listening,
  hint,
  onSwap,
  onSay,
  onAgain,
}: {
  lines: HeardLine[];
  now: Now;
  shots: Shot[];
  /** The lines whose question got help. */
  helped: ReadonlySet<number>;
  /** What the other side is called. */
  other: string;
  /** One microphone hears everyone and the voices are told apart. */
  apart: boolean;
  listening: boolean;
  /** A tip under the last line. */
  hint?: string | undefined;
  onSwap: () => void;
  onSay: (line: number, who: "me" | "them") => void;
  onAgain: (shot: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const names: Record<Speaker, string> = { them: other, me: "You", room: apart ? "Not sure who" : "Heard in the room" };
  // A mixed microphone only says whose words these are once they are finished.
  const talking = (["them", "me", "room"] as const).find((w) => now[w]);
  const recent = lines.slice(-40);
  const from = recent[0]?.id ?? 0;
  const entries: Entry[] = [
    ...recent.map((line) => ({ key: `l${line.id}`, who: line.who, at: line.at, line })),
    ...shots
      .filter((s) => s.after >= from || !recent.length || s.after === 0)
      .map((shot) => ({ key: shot.id, who: "me" as const, at: shot.at, shot })),
  ].sort((a, b) => place(a) - place(b));
  for (const w of ["them", "room", "me"] as const)
    if (now[w]) entries.push({ key: `n${w}`, who: w, at: -1, live: now[w] });
  const size = entries.reduce((n, e) => n + ("line" in e ? e.line.text.length : "live" in e ? e.live.length : 99), 0);
  const settled = shots.at(-1)?.state;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [size, settled, hint]);
  const unsure = apart ? lines.findLast((l) => l.who === "room")?.id : undefined;
  const note = (who: "them" | "me") => (talking === who ? "Speaking" : listening ? "Listening" : "Quiet");
  return (
    <>
      <header className="sides">
        <h2 className="sr">What was said</h2>
        <div>
          <Face who="them" />
          <p>
            {other}
            <small>{note("them")}</small>
          </p>
        </div>
        <div className={`bars ${talking ? `go ${talking}` : ""}`} aria-hidden>
          {BARS.map((h, i) => (
            <i key={i} style={{ height: h, animationDelay: `${-((i * 0.23) % 0.9)}s` }} />
          ))}
        </div>
        <div className="r">
          <p>
            You
            <small>{note("me")}</small>
          </p>
          <Face who="me" />
        </div>
      </header>
      <div className="stagebox">
        <Rings side="them" on={talking === "them" || talking === "room"} />
        <Rings side="me" on={talking === "me" || talking === "room"} />
        <div className="chatlog" ref={box} role="log" aria-label="What was said" tabIndex={0}>
          {entries.length ? (
            entries.map((e, i) => {
              const first = entries[i - 1]?.who !== e.who;
              return (
                <div key={e.key} className={`turn ${e.who} ${first ? "first" : ""}`}>
                  {first && (
                    <p className="name">
                      {names[e.who]}
                      {e.at >= 0 && `, ${clock(e.at)}`}
                    </p>
                  )}
                  {"shot" in e ? (
                    <ShotBubble shot={e.shot} again={() => onAgain(e.shot.id)} />
                  ) : (
                    <p className="bubble wrap">
                      <Words text={"line" in e ? e.line.text : e.live} />
                    </p>
                  )}
                  {"line" in e && helped.has(e.line.id) && (
                    <p className="pill okc">
                      <Check size={15} aria-hidden /> Question heard, help is ready
                    </p>
                  )}
                  {"line" in e && e.line.id === unsure && (
                    <div className="askwho" role="group" aria-label="Who said this?">
                      <span className="mut small">Who said this?</span>
                      <button type="button" className="btn" onClick={() => onSay(e.line.id, "them")}>
                        {other}
                      </button>
                      <button type="button" className="btn" onClick={() => onSay(e.line.id, "me")}>
                        Me
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <p className="mut nothing">The words show up here as people talk.</p>
          )}
          {hint && <p className="pill soft">{hint}</p>}
        </div>
      </div>
      {apart && lines.some((l) => l.voice) && (
        <button type="button" className="swap" onClick={onSwap}>
          <ArrowLeftRight size={16} aria-hidden /> Wrong way round? Swap sides
        </button>
      )}
    </>
  );
}
const place = (e: Entry) => ("line" in e ? e.line.id : "shot" in e ? e.shot.after + 0.5 : Infinity);

function ShotBubble({ shot, again }: { shot: Shot; again: () => void }) {
  return (
    <>
      <div className="bubble shot">
        {/* A small copy made in this browser. It goes away with the page. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shot.thumb} alt="Your screenshot" />
        <span>
          <Camera size={16} aria-hidden /> Screenshot
        </span>
      </div>
      <p className={`pill ${shot.state === "ready" ? "okc" : shot.state === "failed" ? "badc" : "soft"}`} role="status">
        {shot.state === "ready" ? (
          <>
            <Check size={15} aria-hidden /> Answer is ready
          </>
        ) : shot.state === "failed" ? (
          <>
            Not read{" "}
            <button type="button" onClick={again}>
              <RotateCw size={14} aria-hidden /> Try again
            </button>
          </>
        ) : (
          <>
            <span className="bars go me tiny" aria-hidden>
              <i style={{ height: 8 }} />
              <i style={{ height: 14, animationDelay: "-.3s" }} />
              <i style={{ height: 10, animationDelay: "-.6s" }} />
            </span>{" "}
            Reading your screenshot
          </>
        )}
      </p>
    </>
  );
}

/** Before a call on speaker: one sentence tells Recall which of the two voices is the person's. */
export function VoiceCheck({ again, skip }: { again: boolean; skip: () => void }) {
  return (
    <section className="card voicecheck" aria-labelledby="whose">
      <h2 id="whose">Which voice is yours?</h2>
      <p className="mut">
        Say this out loud before the call starts. Your words then show on the right, and theirs on the left.
      </p>
      <div className="rings on centred" aria-hidden>
        {RINGS.slice(0, 4).map((n) => (
          <i key={n} style={{ "--n": n } as React.CSSProperties} />
        ))}
        <span className="face me">
          <Mic size={34} />
        </span>
      </div>
      <p className="say">“Hello, I’m ready for my interview.”</p>
      <p className="mut small" role="status">
        {again ? "Heard you, but not clearly enough. Say it once more." : "Listening for your voice. It is not kept."}
      </p>
      <button type="button" className="btn" onClick={skip}>
        Skip, the call has started
      </button>
    </section>
  );
}
