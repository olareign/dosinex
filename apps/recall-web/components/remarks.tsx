"use client";

import type { Call } from "@dosinex/recall";
import { Mic, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteCall, practiseCall } from "@/lib/actions";
import { Conversation } from "./conversation";
import { useFeedback } from "./feedback";
import { Day, Spinner, useJob } from "./ui";
import "./call.css";

const TABS = [
  ["how", "How it went"],
  ["talk", "Conversation"],
] as const;

/** A call that has ended: how it went, and what was said. */
export function PastCall({ call }: { call: Call }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const { confirm, toast } = useFeedback();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("how");
  const minutes = Math.round(call.seconds / 60);
  const remove = async () => {
    const yes = await confirm({
      title: "Delete this call?",
      body: "The conversation, the answers and the remarks go for good. Practices you made from it stay.",
      yes: "Delete call",
      danger: true,
    });
    if (yes)
      run(
        () => deleteCall(call.id),
        () => {
          toast("Call deleted");
          router.push("/past");
        },
      );
  };
  return (
    <div className="stack wide past">
      <div className="row">
        <div className="stack tight">
          <h1 className="wrap">
            {call.title}
            {call.company && `, ${call.company}`}
          </h1>
          <p className="mut">
            <Day at={call.createdAt} />.{" "}
            {minutes ? `${minutes} ${minutes === 1 ? "minute" : "minutes"}` : "Under a minute"}, {call.helped}{" "}
            {call.helped === 1 ? "question" : "questions"} answered.
          </p>
        </div>
        <button
          type="button"
          className="btn icon"
          aria-label="Delete this call"
          data-tip="Delete this call"
          data-side="left"
          disabled={busy}
          onClick={() => void remove()}
        >
          {busy ? <Spinner /> : <Trash2 size={18} aria-hidden />}
        </button>
      </div>
      <div
        className="underlined"
        role="tablist"
        aria-label="This call"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const to = tab === "how" ? "talk" : "how";
          setTab(to);
          document.getElementById(`tab-${to}`)?.focus();
        }}
      >
        {TABS.map(([key, text]) => (
          <button
            key={key}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls="tab-body"
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
          >
            {text}
          </button>
        ))}
      </div>
      <div key={tab} id="tab-body" role="tabpanel" aria-labelledby={`tab-${tab}`} className="arrive">
        {tab === "how" ? <HowItWent call={call} /> : <Conversation call={call} />}
      </div>
    </div>
  );
}

function HowItWent({ call }: { call: Call }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const r = call.remarks;
  if (!r) return <p className="mut">Too little was heard to say how it went.</p>;
  return (
    <div className="stack wide">
      <p className="lede wrap">{r.headline}</p>
      <div className="halves">
        <Side title="What went well" empty="Nothing stood out from what was heard." points={r.well} />
        <Side title="Work on this" empty="Nothing to change from what was heard." points={r.improve} />
      </div>
      {r.questions.length > 0 && (
        <section className="stack" aria-labelledby="asked">
          <div className="row">
            <h2 id="asked">What you were asked</h2>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                run(
                  () => practiseCall(call.id),
                  (p) => router.push(`/practice/${p.id}`),
                )
              }
            >
              {busy ? <Spinner /> : <Mic size={17} aria-hidden />} Practise these questions
            </button>
          </div>
          <ul className="rows">
            {r.questions.map((q, i) => (
              <li key={i}>
                <h3 className="wrap">{q.question}</h3>
                <p className="mut small wrap">
                  {q.note} {q.again && "Worth practising again."}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {call.remarksBy === "rules" && (
        <p className="mut small">These remarks come from simple built-in checks, not from an AI.</p>
      )}
    </div>
  );
}

function Side({ title, points, empty }: { title: string; points: { title: string; detail: string }[]; empty: string }) {
  return (
    <section className="stack" aria-label={title}>
      <h2>{title}</h2>
      {points.length ? (
        <ul className="rows">
          {points.map((p) => (
            <li key={p.title}>
              <h3 className="wrap">{p.title}</h3>
              {p.detail && <p className="mut wrap">{p.detail}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mut">{empty}</p>
      )}
    </section>
  );
}
