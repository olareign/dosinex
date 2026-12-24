"use client";

import { BASIS_LABEL, type CallHelp } from "@dosinex/recall";
import { useEffect, useState } from "react";
import { tryQuestion } from "@/lib/actions";
import { Spinner, useJob } from "./ui";

// The same quiet sound wave every time, so the server and the browser draw the same one.
const WAVE = Array.from({ length: 150 }, (_, i) => {
  const h = 8 + Math.abs(Math.sin(i * 0.31) * Math.sin(i * 0.083 + 1) * 150) + ((i * 37) % 11);
  return `M${i * 8 + 4},${Math.round(200 - h)}V200`;
}).join("");
export const Wave = () => (
  <svg className="wave" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden>
    <path d={WAVE} />
  </svg>
);

/** "today at 10:00", "tomorrow at 10:00", "on Fri 25 Dec at 10:00", in the reader's own time zone. */
export function When({ at }: { at: string }) {
  const [text, setText] = useState("soon");
  useEffect(() => {
    const d = new Date(at);
    const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const ahead = Math.round((day(d) - day(new Date())) / 86_400_000);
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(d);
    const date = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(d);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows the reader's time zone
    setText(`${ahead === 0 ? "today" : ahead === 1 ? "tomorrow" : `on ${date}`} at ${time}`);
  }, [at]);
  return <time dateTime={at}>{text}</time>;
}

const NOTHING_YET: CallHelp = {
  question: "Tell me about a time something went wrong",
  basis: "memory",
  item: null,
  points: ["What was going wrong", "What you did about it", "What was different afterwards"],
  say: "",
};
/** What a call looks like, from the person's own work, and a box to try any question on it. */
export function Preview({ shows, on }: { shows: CallHelp[]; on: boolean }) {
  const { busy, run } = useJob();
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState<CallHelp | null>(null);
  const [problem, setProblem] = useState("");
  const [still, setStill] = useState(false);
  const many = shows.length > 1 && !tried && !still;
  useEffect(() => {
    if (!many || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setAt((n) => n + 1), 6000);
    return () => clearInterval(t);
  }, [many]);
  const own = shows.length > 0;
  const now = tried ?? (own ? shows[at % shows.length]! : NOTHING_YET);
  return (
    <div className="hear" onPointerEnter={() => setStill(true)} onPointerLeave={() => setStill(false)}>
      <p className="m">What you see when they ask</p>
      <div className="whis" key={now.question} aria-busy={busy} aria-live={tried ? "polite" : "off"}>
        <p className="q wrap">“{now.question}”</p>
        <ul>
          {now.points.slice(0, 4).map((p) => (
            <li key={p} className="wrap">
              {p}
            </li>
          ))}
        </ul>
        <p className={`from ${now.basis === "none" ? "no" : ""}`}>
          {now.basis === "none"
            ? BASIS_LABEL.none
            : now.item
              ? `From your story “${now.item.title}”`
              : own || tried
                ? BASIS_LABEL.memory
                : "Your own words go here"}
        </p>
      </div>
      {on && (
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            const question = typed.trim();
            if (question.length < 3) return setProblem("Type a question first.");
            setProblem("");
            run(
              () => tryQuestion(question),
              setTried,
              (r) => setProblem(r.message),
            );
          }}
        >
          <input
            aria-label="Type a question they might ask"
            placeholder="Type any question they might ask"
            maxLength={300}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button type="submit" className="btn lead" disabled={busy}>
            {busy && <Spinner />} {busy ? "Looking" : "Show me"}
          </button>
        </form>
      )}
      {problem && (
        <p className="askerr" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
