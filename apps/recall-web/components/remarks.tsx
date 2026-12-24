"use client";

import type { Call } from "@dosinex/recall";
import { ArrowUpRight, Check, Mic, Radio, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteCall, practiseCall } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { Spinner, useJob } from "./ui";

/** After the call: what went well, what to work on, and each question that was asked. */
export function Remarks({ call }: { call: Call }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const { confirm, toast } = useFeedback();
  const r = call.remarks;
  const weak = r?.questions.filter((q) => q.again).length ?? 0;
  const minutes = Math.round(call.seconds / 60);
  const helpFor = (question: string) => call.moments.find((m) => m.question.toLowerCase() === question.toLowerCase());
  const remove = async () => {
    const yes = await confirm({
      title: "Delete this call?",
      body: "Its remarks, questions and help go for good. Practices you made from it stay.",
      yes: "Delete call",
      danger: true,
    });
    if (yes)
      run(
        () => deleteCall(call.id),
        () => {
          toast("Call deleted");
          router.push("/live");
        },
      );
  };
  return (
    <div className="stack wide">
      <section className="hero">
        <div className="stack tight" style={{ gap: 6 }}>
          <h1>{r?.headline ?? "The call has ended"}</h1>
          <p>
            {call.title}
            {call.company && `, ${call.company}`}. {minutes ? `${minutes} min` : "Under a minute"}
            {r && `, ${r.questions.length} ${r.questions.length === 1 ? "question" : "questions"} asked`}.
          </p>
        </div>
        {r && r.questions.length > 0 ? (
          <button
            type="button"
            className="btn primary"
            style={{ flexShrink: 0 }}
            disabled={busy}
            onClick={() =>
              run(
                () => practiseCall(call.id),
                (p) => router.push(`/practice/${p.id}`),
              )
            }
          >
            {busy ? <Spinner /> : <Mic size={18} aria-hidden />}{" "}
            {weak ? `Practise ${weak === 1 ? "it" : Math.min(weak, 8)} again` : "Practise them"}
          </button>
        ) : (
          <Link className="btn primary" href="/live">
            <Radio size={18} aria-hidden /> Start another call
          </Link>
        )}
      </section>
      {r ? (
        <>
          <div className="halves">
            <Side title="What went well" empty="Nothing stood out from what was heard." points={r.well} good />
            <Side title="What to work on" empty="Nothing to change from what was heard." points={r.improve} />
          </div>
          {r.questions.length > 0 && (
            <section className="card" aria-labelledby="asked">
              <h2 id="asked" style={{ marginBottom: 14 }}>
                What you were asked
              </h2>
              <ul className="rows">
                {r.questions.map((q, i) => {
                  const m = helpFor(q.question);
                  return (
                    <li key={i} className="row">
                      <div>
                        <h3 className="wrap">{q.question}</h3>
                        <p className="mut small wrap">
                          {q.note}
                          {m?.item && ` Recall reminded you of “${m.item.title}”.`}
                        </p>
                      </div>
                      <span className={`chip ${q.again ? "warnc" : "okc"}`}>{q.again ? "Practise again" : "Good"}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {call.remarksBy === "rules" && (
            <p className="mut small">These remarks come from simple built-in checks, not from an AI.</p>
          )}
        </>
      ) : (
        <p className="note">
          Too little was heard to write remarks. Next time, check that the words show up under “What was said”.
        </p>
      )}
      <div className="btns">
        <Link className="btn" href="/live">
          All calls
        </Link>
        <button type="button" className="btn" disabled={busy} onClick={() => void remove()}>
          <Trash2 size={17} aria-hidden /> Delete this call
        </button>
      </div>
    </div>
  );
}

function Side({
  title,
  points,
  empty,
  good,
}: {
  title: string;
  points: { title: string; detail: string }[];
  empty: string;
  good?: boolean;
}) {
  const Icon = good ? Check : ArrowUpRight;
  return (
    <section className="card stack" aria-label={title}>
      <h2>{title}</h2>
      {points.length ? (
        <ul className="stack">
          {points.map((p) => (
            <li key={p.title} className="remark">
              <span className={`tile ${good ? "okt" : ""}`}>
                <Icon size={19} aria-hidden />
              </span>
              <div>
                <h3 className="wrap">{p.title}</h3>
                {p.detail && <p className="mut wrap">{p.detail}</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mut">{empty}</p>
      )}
    </section>
  );
}
