"use client";

import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Sparkles, Trash2 } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import {
  blankItem,
  deleteItemAction,
  draftMoreAction,
  importItemsAction,
  moveItemAction,
  saveItemAction,
  saveSettingsAction,
  type HiringResult,
} from "@/app/(recruit)/recruit/hiring-actions";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";
import { TaskSettings } from "./TaskSettings";
import {
  ITEM_KINDS,
  KIND_LABEL,
  hasOptions,
  isAutoKind,
  type AnswerKey,
  type Item,
  type ItemInput,
  type ItemKind,
  TASK_KINDS,
} from "@/content/assessments";

function Status({ state }: { state: HiringResult | null }) {
  if (!state) return null;
  return state.ok ? (
    state.notice ? (
      <p className="hr-notice" role="status">
        {state.notice}
      </p>
    ) : null
  ) : (
    <p className="hr-error" role="alert">
      {state.error}
    </p>
  );
}

export function SettingsForm({
  id,
  a,
  locked,
}: {
  id: string;
  a: { title: string; instructions: string; timeLimitMin: number; passMark: number | null; onePerScreen: boolean };
  locked: boolean;
}) {
  const [state, run, pending] = useActionState<HiringResult | null, FormData>(saveSettingsAction.bind(null, id), null);
  const err = (n: string) => (state && !state.ok ? state.field?.[n] : undefined);
  return (
    <form action={run} className="hr-pad">
      <b>Settings</b>
      <Status state={state} />
      <label className="hr-field">
        Title
        <input
          className="sp-input"
          name="title"
          defaultValue={a.title}
          maxLength={160}
          placeholder="e.g. IFRS reporting check"
        />
        {err("title") && <span className="hr-field-err">{err("title")}</span>}
      </label>
      <label className="hr-field">
        Instructions <small>shown before they start</small>
        <textarea
          className="sp-input"
          name="instructions"
          defaultValue={a.instructions}
          rows={3}
          maxLength={2000}
          placeholder="e.g. Answer in your own words. You may use a calculator."
        />
      </label>
      <div className="hr-two">
        <label className="hr-field">
          Time limit, minutes
          <input
            className="sp-input"
            name="timeLimitMin"
            type="number"
            inputMode="numeric"
            min={5}
            max={240}
            defaultValue={a.timeLimitMin}
            disabled={locked}
            placeholder="45"
          />
          {err("timeLimitMin") && <span className="hr-field-err">{err("timeLimitMin")}</span>}
        </label>
        <label className="hr-field">
          Pass mark <small>optional</small>
          <input
            className="sp-input"
            name="passMark"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={a.passMark ?? ""}
            placeholder="e.g. 60"
          />
        </label>
      </div>
      {locked && <input type="hidden" name="timeLimitMin" value={a.timeLimitMin} />}
      <label className="hr-field">
        Questions shown
        <select className="sp-input" name="onePerScreen" defaultValue={a.onePerScreen ? "on" : "off"}>
          <option value="on">One per screen</option>
          <option value="off">All on one page</option>
        </select>
      </label>
      <button type="submit" className="sp-btn sp-btn--ghost" disabled={pending} style={{ justifySelf: "start" }}>
        {pending ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}

const keyOptions = (k: AnswerKey | null) => (k && "options" in k ? k.options : []);

/**
 * One question, editable in place. Saves the whole question; the server checks it is complete. In a long assessment
 * (`fold`) it shows as one line until opened, so twenty questions read as a list, not a wall of forms; edits stay
 * while it is folded. Picking it in the outline (the #q-… link) opens it.
 */
export function ItemEditor({
  assessmentId,
  item,
  n,
  total,
  locked,
  fold = false,
  startOpen = true,
}: {
  assessmentId: string;
  item: Item;
  n: number;
  total: number;
  locked: boolean;
  fold?: boolean;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(!fold || startOpen);
  useEffect(() => {
    if (!fold) return;
    const check = () => {
      if (window.location.hash === `#q-${item.id}`) setOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [fold, item.id]);
  const [it, setIt] = useState<ItemInput>(item);
  const [state, setState] = useState<HiringResult | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const set = (patch: Partial<ItemInput>) => setIt((x) => ({ ...x, ...patch }));
  const save = () => start(async () => setState(await saveItemAction(assessmentId, item.id, item.position, it)));
  const del = () =>
    start(async () => {
      setAsking(false);
      setState(await deleteItemAction(assessmentId, item.id));
    });
  const move = (d: -1 | 1) => start(async () => setState(await moveItemAction(assessmentId, item.id, d)));
  const changeKind = (kind: ItemKind) =>
    start(async () => {
      const blank = await blankItem(kind);
      setIt({
        ...blank,
        prompt: it.prompt,
        section: it.section,
        config: blank.config,
        options: hasOptions(kind) && it.options.length >= 2 ? it.options : blank.options,
      });
    });
  const correct = keyOptions(it.answerKey);
  const toggleCorrect = (i: number) =>
    set({
      answerKey: {
        options: it.kind === "single" ? [i] : correct.includes(i) ? correct.filter((x) => x !== i) : [...correct, i],
      },
    });

  if (fold && !open)
    return (
      <article className="hr-card hr-item hr-item--folded" id={`q-${item.id}`} aria-label={`Question ${n}`}>
        <button type="button" className="hr-fold" onClick={() => setOpen(true)} aria-expanded={false}>
          <span className="hr-qn">{n}</span>
          <span className="hr-fold-text">
            <b>{it.prompt || "No question text yet"}</b>
            <small>
              {KIND_LABEL[it.kind]} · {it.points} {it.points === 1 ? "point" : "points"}
              {it.section ? ` · ${it.section}` : ""}
            </small>
          </span>
          <ChevronDown size={18} aria-hidden="true" />
          <span className="sp-visually-hidden">Open question {n}</span>
        </button>
      </article>
    );

  return (
    <article className="hr-card hr-item" id={`q-${item.id}`} aria-label={`Question ${n}`}>
      <div className="hr-item-h">
        <b>
          Question {n} <span className="hr-muted">· {KIND_LABEL[it.kind]}</span>
        </b>
        <span className="hr-row">
          {fold && (
            <button
              type="button"
              className="hr-mini"
              onClick={() => setOpen(false)}
              aria-expanded={true}
              aria-label={`Fold question ${n}`}
              title="Fold"
            >
              <ChevronUp size={14} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="hr-mini"
            onClick={() => move(-1)}
            disabled={pending || n === 1 || locked}
            aria-label="Move up"
          >
            <ArrowUp size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="hr-mini"
            onClick={() => move(1)}
            disabled={pending || n === total || locked}
            aria-label="Move down"
          >
            <ArrowDown size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="hr-mini hr-mini--danger"
            onClick={() => setAsking(true)}
            disabled={pending || locked}
            aria-label={`Delete question ${n}`}
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </span>
      </div>
      <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 12 }}>
        <div className="hr-kinds" role="group" aria-label="Question type">
          {ITEM_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className="hr-kind"
              aria-pressed={it.kind === k}
              onClick={() => changeKind(k)}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <div className="hr-two">
          <label className="hr-field">
            Section <small>optional</small>
            <input
              className="sp-input"
              value={it.section}
              onChange={(e) => set({ section: e.target.value })}
              maxLength={80}
              placeholder="e.g. Knowledge"
            />
          </label>
          <label className="hr-field">
            Points
            <input
              className="sp-input"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={it.points}
              onChange={(e) => set({ points: Number(e.target.value) || 0 })}
              placeholder="5"
            />
          </label>
        </div>
        <label className="hr-field">
          Question
          <textarea
            className="sp-input"
            rows={3}
            value={it.prompt}
            onChange={(e) => set({ prompt: e.target.value })}
            maxLength={2000}
            placeholder="Write the question or task"
          />
        </label>

        {hasOptions(it.kind) && (
          <div style={{ display: "grid", gap: 8 }}>
            <span className="hr-field">
              Options <small>tick the correct {it.kind === "single" ? "one" : "ones"}</small>
            </span>
            {it.options.map((o, i) => (
              <div key={i} className="hr-opt">
                <input
                  type={it.kind === "single" ? "radio" : "checkbox"}
                  name={`correct-${item.id}`}
                  checked={correct.includes(i)}
                  onChange={() => toggleCorrect(i)}
                  aria-label={`Option ${i + 1} is correct`}
                />
                <input
                  className="sp-input"
                  type="text"
                  value={o}
                  maxLength={300}
                  placeholder={`Option ${i + 1}`}
                  onChange={(e) => set({ options: it.options.map((x, k) => (k === i ? e.target.value : x)) })}
                />
                <button
                  type="button"
                  className="hr-mini"
                  disabled={it.options.length <= 2}
                  aria-label={`Remove option ${i + 1}`}
                  onClick={() =>
                    set({
                      options: it.options.filter((_, k) => k !== i),
                      answerKey: { options: correct.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) },
                    })
                  }
                >
                  ✕
                </button>
              </div>
            ))}
            {it.options.length < 10 && (
              <button
                type="button"
                className="sp-btn sp-btn--ghost"
                style={{ justifySelf: "start" }}
                onClick={() => set({ options: [...it.options, ""] })}
              >
                + Add option
              </button>
            )}
          </div>
        )}
        {it.kind === "truefalse" && (
          <label className="hr-field">
            Correct answer
            <select
              className="sp-input"
              value={it.answerKey && "truth" in it.answerKey && it.answerKey.truth ? "true" : "false"}
              onChange={(e) => set({ answerKey: { truth: e.target.value === "true" } })}
            >
              <option value="true">True</option>
              <option value="false">False</option>
            </select>
          </label>
        )}
        {(it.kind === "gap" || it.kind === "short") && (
          <label className="hr-field">
            Accepted answers{" "}
            <small>
              {it.kind === "short"
                ? "optional; exact matches are marked automatically, others wait for you"
                : "one per line; case and spacing do not matter"}
            </small>
            <textarea
              className="sp-input"
              rows={2}
              value={it.answerKey && "accept" in it.answerKey ? it.answerKey.accept.join("\n") : ""}
              placeholder="e.g. Deferred tax"
              onChange={(e) => {
                const accept = e.target.value
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean);
                set({ answerKey: accept.length ? { accept } : it.kind === "gap" ? { accept: [""] } : null });
              }}
            />
          </label>
        )}
        {it.kind === "number" && (
          <div className="hr-two">
            <label className="hr-field">
              Correct number
              <input
                className="sp-input"
                type="number"
                step="any"
                value={it.answerKey && "value" in it.answerKey ? it.answerKey.value : 0}
                onChange={(e) =>
                  set({
                    answerKey: {
                      value: Number(e.target.value),
                      tolerance: it.answerKey && "tolerance" in it.answerKey ? it.answerKey.tolerance : 0,
                    },
                  })
                }
                placeholder="0.5"
              />
            </label>
            <label className="hr-field">
              Allowed difference
              <input
                className="sp-input"
                type="number"
                step="any"
                min={0}
                value={it.answerKey && "tolerance" in it.answerKey ? it.answerKey.tolerance : 0}
                onChange={(e) =>
                  set({
                    answerKey: {
                      value: it.answerKey && "value" in it.answerKey ? it.answerKey.value : 0,
                      tolerance: Math.max(0, Number(e.target.value)),
                    },
                  })
                }
                placeholder="0"
              />
            </label>
          </div>
        )}
        {TASK_KINDS.includes(it.kind) && (
          <TaskSettings kind={it.kind} config={it.config} onChange={(config) => set({ config })} />
        )}
        {!isAutoKind(it.kind) && it.kind !== "short" && it.kind !== "code" && (
          <div style={{ display: "grid", gap: 8 }}>
            <span className="hr-field">
              Scoring guide <small>what earns points; the assistant marks against this and you confirm</small>
            </span>
            {it.guide.map((g, i) => (
              <div key={i} className="hr-opt">
                <span className="hr-qn">{i + 1}</span>
                <input
                  className="sp-input"
                  type="text"
                  value={g.text}
                  maxLength={200}
                  placeholder="e.g. Names the standard"
                  onChange={(e) =>
                    set({ guide: it.guide.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })
                  }
                />
                <input
                  className="sp-input"
                  type="number"
                  min={0}
                  max={100}
                  style={{ width: 80 }}
                  value={g.points}
                  aria-label={`Points for line ${i + 1}`}
                  placeholder="5"
                  onChange={(e) =>
                    set({
                      guide: it.guide.map((x, k) => (k === i ? { ...x, points: Number(e.target.value) || 0 } : x)),
                    })
                  }
                />
              </div>
            ))}
            <span className="hr-row">
              {it.guide.length < 8 && (
                <button
                  type="button"
                  className="sp-btn sp-btn--ghost"
                  onClick={() => set({ guide: [...it.guide, { text: "", points: 5 }] })}
                >
                  + Add line
                </button>
              )}
              {it.guide.length > 1 && (
                <button
                  type="button"
                  className="sp-btn sp-btn--ghost"
                  onClick={() => set({ guide: it.guide.slice(0, -1) })}
                >
                  Remove last line
                </button>
              )}
              <span className="hr-fine">
                Lines add up to {it.guide.reduce((s, g) => s + g.points, 0)} of {it.points} points
              </span>
            </span>
            {(it.kind === "file" || it.kind === "review") && (
              <span className="hr-fine">Attach the file they need (a statement, a drawing) after saving, below.</span>
            )}
          </div>
        )}
        <button
          type="button"
          className="sp-btn sp-btn--primary"
          onClick={save}
          disabled={pending}
          style={{ justifySelf: "start" }}
        >
          {pending ? "Saving…" : "Save question"}
        </button>
      </fieldset>
      <Status state={state} />
      <ConfirmDialog
        open={asking}
        title={`Delete question ${n}?`}
        body="It is removed from this assessment. You can add it again before sending."
        confirmLabel="Delete"
        pending={pending}
        onCancel={() => setAsking(false)}
        onConfirm={del}
      />
    </article>
  );
}

export function AddQuestion({ assessmentId, position }: { assessmentId: string; position: number }) {
  const [kind, setKind] = useState<ItemKind>("single");
  const [state, setState] = useState<HiringResult | null>(null);
  const [pending, start] = useTransition();
  const add = () =>
    start(async () => {
      const blank = await blankItem(kind);
      // A new question starts as a draft the recruiter fills in; it is saved complete, so give it placeholder text.
      const seed: ItemInput = {
        ...blank,
        prompt: "New question. Write it here.",
        options: hasOptions(kind) ? ["First option", "Second option"] : blank.options,
        answerKey: kind === "gap" ? { accept: ["answer"] } : blank.answerKey,
        guide: blank.guide.map((g) => ({ ...g, text: g.text || "Answers the question fully" })),
      };
      setState(await saveItemAction(assessmentId, crypto.randomUUID(), position, seed));
    });
  return (
    <div className="hr-card hr-pad">
      <b>Add a question</b>
      <div className="hr-row">
        <label className="hr-move" style={{ minWidth: 200 }}>
          <span className="sp-visually-hidden">Type</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
            {ITEM_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="sp-btn sp-btn--primary" onClick={add} disabled={pending}>
          {pending ? "Adding…" : "+ Add question"}
        </button>
        <span className="hr-fine">Tasks: coding, front-end, design, system design, video or voice.</span>
      </div>
      <Status state={state} />
    </div>
  );
}

export function Assistant({ assessmentId, brief }: { assessmentId: string; brief: string }) {
  const [state, setState] = useState<HiringResult | null>(null);
  const [imp, run, importing] = useActionState<HiringResult | null, FormData>(
    importItemsAction.bind(null, assessmentId),
    null,
  );
  const [pending, start] = useTransition();
  return (
    <section className="hr-ai" aria-label="Assistant">
      <span className="hr-ai-lb">
        <Sparkles size={14} aria-hidden="true" /> Assistant
      </span>
      <span className="hr-fine">
        {brief
          ? `Works from the role brief: “${brief.slice(0, 120)}”.`
          : "Add a brief to the role so the assistant knows who you need."}{" "}
        Check every question it writes.
      </span>
      <button
        type="button"
        className="sp-btn sp-btn--ghost"
        disabled={pending}
        onClick={() => start(async () => setState(await draftMoreAction(assessmentId)))}
      >
        {pending ? "Drafting…" : "Draft more questions"}
      </button>
      <Status state={state} />
      <form action={run} style={{ display: "grid", gap: 8 }}>
        <label className="hr-field">
          Import questions
          <small>
            Paste them, one per paragraph. Options on their own lines starting with “-”; put * before the correct one.
          </small>
          <textarea
            className="sp-input"
            name="text"
            rows={5}
            maxLength={20000}
            placeholder={"Which statement shows cash flows?\n- Profit or loss\n* - Cash flows\n- Financial position"}
          />
        </label>
        <button type="submit" className="sp-btn sp-btn--ghost" disabled={importing}>
          {importing ? "Importing…" : "Import"}
        </button>
        <Status state={imp} />
      </form>
    </section>
  );
}
