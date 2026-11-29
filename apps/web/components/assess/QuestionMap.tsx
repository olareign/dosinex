"use client";

import { useState } from "react";
import { questionGroups, type MapFilter, type MapQuestion } from "@/content/question-map";

/**
 * Where you are in the test and what is left: a filter (All, To answer, Flagged), then the questions in small groups
 * with their progress. The same map sits beside the question on a wide screen and opens as a sheet on a phone.
 */
export function QuestionMap({
  questions,
  at,
  onPick,
}: {
  questions: MapQuestion[];
  at: number;
  onPick: (index: number) => void;
}) {
  const [filter, setFilter] = useState<MapFilter>("all");
  const todo = questions.filter((q) => !q.answered).length;
  const flagged = questions.filter((q) => q.flagged).length;
  const groups = questionGroups(questions, filter);
  const tabs: { v: MapFilter; label: string; n: number }[] = [
    { v: "all", label: "All", n: questions.length },
    { v: "todo", label: "To do", n: todo },
    { v: "flagged", label: "Flagged", n: flagged },
  ];

  return (
    <div className="qm">
      <div className="qm-filter" role="group" aria-label="Show questions">
        {tabs.map((t) => (
          <button key={t.v} type="button" aria-pressed={filter === t.v} onClick={() => setFilter(t.v)}>
            {t.label} <i>{t.n}</i>
          </button>
        ))}
      </div>
      {groups.length === 0 && (
        <p className="qm-empty" role="status">
          {filter === "todo" ? "Every question has an answer." : "Nothing flagged. Use Flag for later on a question."}
        </p>
      )}
      {groups.map((g) => (
        <section key={g.label} className="qm-group" aria-label={g.label}>
          <div className="qm-head">
            <b>{g.label}</b>
            <span>
              {g.answered}/{g.total}
            </span>
          </div>
          <div className="qm-meter" aria-hidden="true">
            <i style={{ width: `${g.total ? (g.answered / g.total) * 100 : 0}%` }} />
          </div>
          <div className="qm-nums">
            {g.items.map(({ index, q }) => (
              <button
                key={q.id}
                type="button"
                className={`${q.answered ? "d" : ""}${q.flagged ? " f" : ""}`}
                aria-current={index === at ? "step" : undefined}
                aria-label={`Question ${index + 1}${q.answered ? ", answered" : ", not answered"}${q.flagged ? ", flagged" : ""}`}
                onClick={() => onPick(index)}
              >
                {index + 1}
              </button>
            ))}
          </div>
        </section>
      ))}
      <p className="qm-key" aria-hidden="true">
        <span>
          <i className="qm-sw d" /> Answered
        </span>
        <span>
          <i className="qm-sw f" /> Flagged
        </span>
        <span>
          <i className="qm-sw c" /> Now
        </span>
      </p>
    </div>
  );
}
