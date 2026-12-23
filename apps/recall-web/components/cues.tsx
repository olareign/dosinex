"use client";

import { BASIS_LABEL, type Cue, type CueCard, CueInput } from "@dosinex/recall";
import { ArrowRight, Pencil, PictureInPicture2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { deleteCue, editCue } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { useFeedback } from "./feedback";
import { Modal } from "./modal";
import { Field, Spinner, useJob } from "./ui";

/** Chrome and Edge can keep a small window above other apps; elsewhere the button is not shown. */
type Pip = { requestWindow: (o: { width: number; height: number }) => Promise<Window> };
const pip = (): Pip | undefined => (window as unknown as { documentPictureInPicture?: Pip }).documentPictureInPicture;
const never = () => () => undefined;

export function CueScreen({ cues, open }: { cues: Cue[]; open: string }) {
  const [id, setId] = useState(cues.find((c) => c.id === open)?.id ?? cues[0]!.id);
  const [on, setOn] = useState(0);
  const [editing, setEditing] = useState(false);
  const [small, setSmall] = useState<Window | null>(null);
  const canFloat = useSyncExternalStore(
    never,
    () => !!pip(),
    () => false,
  );
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  const index = Math.max(
    0,
    cues.findIndex((c) => c.id === id),
  );
  const cue = cues[index]!;
  const pick = (next: string) => {
    setId(next);
    setOn(0);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, select, dialog")) return;
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (step) setOn((n) => Math.min(cue.cards.length - 1, Math.max(0, n + step)));
    };
    const windows = [window, ...(small ? [small] : [])];
    windows.forEach((w) => w.addEventListener("keydown", key));
    return () => windows.forEach((w) => w.removeEventListener("keydown", key));
  }, [cue.cards.length, small]);
  useEffect(() => () => small?.close(), [small]);

  const float = async () => {
    try {
      const w = await pip()!.requestWindow({ width: 380, height: 560 });
      document
        .querySelectorAll('style, link[rel="stylesheet"]')
        .forEach((s) => w.document.head.append(s.cloneNode(true)));
      w.document.documentElement.className = document.documentElement.className;
      w.document.documentElement.dataset.theme = document.documentElement.dataset.theme;
      w.document.title = "Recall cues";
      w.addEventListener("pagehide", () => setSmall(null));
      setSmall(w);
    } catch {
      toast("The small window could not open. Your cues are still here.", true);
    }
  };
  const cards = <Cards cards={cue.cards} on={Math.min(on, cue.cards.length - 1)} pick={setOn} />;
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="story">Story</label>
        <select id="story" className="input" value={cue.id} onChange={(e) => pick(e.target.value)}>
          {cues.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>
      {cards}
      <p className="mut small">Tap a card, or use the left and right arrow keys, to make it the big one.</p>
      <div className="btns">
        <button
          type="button"
          className="btn primary"
          disabled={cues.length < 2}
          onClick={() => pick(cues[(index + 1) % cues.length]!.id)}
        >
          Next story <ArrowRight size={17} aria-hidden />
        </button>
        {canFloat && (
          <button type="button" className="btn" onClick={small ? () => small.close() : float}>
            <PictureInPicture2 size={17} aria-hidden /> {small ? "Close small window" : "Keep in a small window"}
          </button>
        )}
        <button type="button" className="btn" onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden /> Edit cues
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={async () => {
            if (
              await confirm({
                title: "Delete these cues?",
                body: `The cues for "${cue.title}" go for good. The story stays in your memory.`,
                yes: "Delete cues",
                danger: true,
              })
            )
              run(
                () => deleteCue(cue.id),
                () => {
                  const next = cues.find((c) => c.id !== cue.id);
                  if (next) pick(next.id);
                  toast("Cues deleted");
                },
              );
          }}
        >
          {busy ? <Spinner /> : <Trash2 size={16} aria-hidden />} Delete
        </button>
      </div>
      <section className="card stack tight" aria-labelledby="full">
        <div className="row">
          <h2 id="full" className="wrap">
            {cue.title}
          </h2>
          <span className={`chip ${cue.basis === "none" ? "warnc" : "okc"}`}>{BASIS_LABEL[cue.basis]}</span>
        </div>
        {cue.question && <p className="mut">{cue.question}</p>}
        <p className="wrap" style={{ maxWidth: 760 }}>
          {cue.story}
        </p>
      </section>
      {editing && <EditCues cue={cue} onClose={() => setEditing(false)} />}
      {small &&
        createPortal(
          <div className="pop stack">
            <h2>{cue.title}</h2>
            {cards}
          </div>,
          small.document.body,
        )}
    </div>
  );
}

const Cards = ({ cards, on, pick }: { cards: CueCard[]; on: number; pick: (n: number) => void }) => (
  <div className="cards">
    {cards.map((c, i) => (
      <button key={i} type="button" className="cue" aria-pressed={i === on} onClick={() => pick(i)}>
        <span className={i === on ? "" : "mut"}>{c.label}</span>
        <span className="w">{c.words}</span>
        {c.details.length > 0 && (
          <ul>
            {c.details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
      </button>
    ))}
  </div>
);

function EditCues({ cue, onClose }: { cue: Cue; onClose: () => void }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const [title, setTitle] = useState(cue.title);
  const [cards, setCards] = useState(
    cue.cards.map((c) => ({ label: c.label, words: c.words, details: c.details.join("\n") })),
  );
  const [error, setError] = useState("");
  const put = (n: number, part: Partial<(typeof cards)[number]>) => {
    setError("");
    setCards(cards.map((c, i) => (i === n ? { ...c, ...part } : c)));
  };
  return (
    <Modal title="Edit cues" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const input = {
            title,
            cards: cards.map((c) => ({
              ...c,
              details: c.details
                .split("\n")
                .map((d) => d.trim())
                .filter(Boolean),
            })),
          };
          const bad = fieldErrors(CueInput, input);
          if (bad)
            return setError(bad.title ?? "Every cue needs a label and a few words, with at most 4 short reminders.");
          run(
            () => editCue(cue.id, input),
            () => {
              toast("Cues saved");
              onClose();
            },
            (r) => setError(r.message),
          );
        }}
      >
        <Field
          label="Title"
          name="title"
          placeholder="The night payouts ran twice"
          value={title}
          max={200}
          onChange={setTitle}
        />
        {cards.map((c, i) => (
          <fieldset
            key={i}
            className="stack tight"
            style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 14, margin: 0 }}
          >
            <legend className="mut small">Cue {i + 1}</legend>
            <Field
              label="Label"
              name={`label${i}`}
              placeholder="What broke"
              value={c.label}
              max={40}
              onChange={(label) => put(i, { label })}
            />
            <Field
              label="Few words"
              name={`words${i}`}
              placeholder="Payouts ran twice"
              value={c.words}
              max={80}
              onChange={(words) => put(i, { words })}
            />
            <Field
              label="Reminders, one on each line"
              name={`details${i}`}
              area
              rows={3}
              placeholder="After a restart"
              value={c.details}
              max={600}
              onChange={(details) => put(i, { details })}
            />
            {cards.length > 1 && (
              <button type="button" className="btn" onClick={() => setCards(cards.filter((_, n) => n !== i))}>
                <Trash2 size={16} aria-hidden /> Remove cue {i + 1}
              </button>
            )}
          </fieldset>
        ))}
        {cards.length < 5 && (
          <button
            type="button"
            className="btn"
            onClick={() => setCards([...cards, { label: "", words: "", details: "" }])}
          >
            <Plus size={17} aria-hidden /> Add a cue
          </button>
        )}
        {error && (
          <p className="note badn" role="alert">
            {error}
          </p>
        )}
        <div className="btns">
          <button type="submit" className="btn primary" disabled={busy}>
            {busy && <Spinner />} Save cues
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}
