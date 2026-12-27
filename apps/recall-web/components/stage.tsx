"use client";

import { BASIS_LABEL, type CallHelp } from "@dosinex/recall";
import { useEffect, useState } from "react";
import { tryQuestion } from "@/lib/actions";
import { Spinner, useJob } from "./ui";
import "./stage.css";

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
/** The words on the card: what they asked, and what to say about it. */
function Shown({ help, busy, said, own }: { help: CallHelp; busy?: boolean; said?: boolean; own: boolean }) {
  return (
    <div className="shown" aria-busy={busy} aria-live={said ? "polite" : "off"}>
      <p className="q wrap">“{help.question}”</p>
      <ul>
        {help.points.slice(0, 4).map((p, i) => (
          <li key={p} style={{ "--i": i } as React.CSSProperties}>
            {p}
          </li>
        ))}
      </ul>
      <p className="from wrap" data-none={help.basis === "none" || undefined}>
        {help.basis === "none"
          ? BASIS_LABEL.none
          : help.item
            ? `From your story “${help.item.title}”`
            : own
              ? BASIS_LABEL.memory
              : "Your own story goes here"}
      </p>
    </div>
  );
}
/** The same card on the same picture, only to look at. */
export const Glimpse = ({ help }: { help?: CallHelp }) => (
  <div className="scene glimpse">
    <div className="cuecard">
      <Shown help={help ?? NOTHING_YET} own={help !== undefined} />
    </div>
  </div>
);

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
    <div className="scene" onPointerEnter={() => setStill(true)} onPointerLeave={() => setStill(false)}>
      <div className="cuecard">
        <p className="sr">What you see when they ask</p>
        <Shown key={now.question} help={now} busy={busy} said={tried !== null} own={own || tried !== null} />
        {on && (
          <form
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
              className="input"
              aria-label="Type a question they might ask"
              placeholder="Try a question they might ask"
              maxLength={300}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <button type="submit" className="btn" disabled={busy}>
              {busy && <Spinner />} {busy ? "Looking" : "Show me"}
            </button>
          </form>
        )}
        {problem && (
          <p className="err" role="alert">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}
