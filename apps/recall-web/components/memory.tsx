"use client";

import { type ImportRecord, type Item, ITEM_KIND_LABEL, ItemInput, ItemKind } from "@dosinex/recall";
import { Check, NotebookText, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { forgetEverything, keepItems, makeCues, retryImport, saveItem, setItemState } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { useFeedback } from "./feedback";
import { Modal } from "./modal";
import { Day, Field, Spinner, useJob } from "./ui";

const CERTAINTY: Record<Item["certainty"], string> = {
  told: "You said this",
  seen: "Seen in your work",
  guess: "A guess, please check",
  cv: "From your CV",
};

export function MemoryItem({ item }: { item: Item }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const set = (state: "kept" | "removed" | "waiting", said: string) =>
    run(
      () => setItemState(item.id, state),
      () => toast(said),
    );
  const story = item.kind === "story" || item.kind === "project";
  return (
    <article className="card stack tight" aria-label={item.title}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <h2 className="wrap">{item.title}</h2>
        <span className="chip plain">{ITEM_KIND_LABEL[item.kind]}</span>
      </div>
      {(item.organisation || item.period) && (
        <p className="mut">{[item.organisation, item.period].filter(Boolean).join(", ")}</p>
      )}
      {item.body && <p className="wrap">{item.body}</p>}
      {item.checkReason && (
        <p className="note warnn">
          <TriangleAlert size={18} aria-hidden />
          {item.checkReason}
        </p>
      )}
      <p className="mut small">
        {item.originLabel}. {item.edited ? "Changed by you" : CERTAINTY[item.certainty]}.
      </p>
      <div className="btns">
        {item.state !== "kept" && (
          <button type="button" className="btn soft" disabled={busy} onClick={() => set("kept", "Kept")}>
            {busy ? <Spinner /> : <Check size={17} aria-hidden />} Keep
          </button>
        )}
        {item.state === "kept" &&
          story &&
          (item.hasCue ? (
            <Link className="btn" href="/cues">
              <NotebookText size={17} aria-hidden /> Open cues
            </Link>
          ) : (
            <button
              type="button"
              className="btn soft"
              disabled={busy}
              onClick={() =>
                run(
                  () => makeCues(item.id),
                  (c) => router.push(`/cues?open=${c.id}`),
                )
              }
            >
              {busy ? <Spinner /> : <NotebookText size={17} aria-hidden />} Make cues
            </button>
          ))}
        <button type="button" className="btn" disabled={busy} onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden /> Edit
        </button>
        {item.state !== "removed" && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => set("removed", "Removed. Recall will not use it")}
          >
            <Trash2 size={16} aria-hidden /> Remove
          </button>
        )}
      </div>
      {editing && <ItemForm item={item} onClose={() => setEditing(false)} />}
    </article>
  );
}

export function KeepAll({ ids }: { ids: string[] }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  if (ids.length < 2) return null;
  return (
    <div className="note" style={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <span>{ids.length} items on this page look fine.</span>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() =>
          run(
            () => keepItems(ids),
            (r) => toast(`Kept ${r.kept} items`),
          )
        }
      >
        {busy && <Spinner />} Keep these {ids.length}
      </button>
    </div>
  );
}

export function AddItem() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <Plus size={18} aria-hidden /> Write one
      </button>
      {open && <ItemForm onClose={() => setOpen(false)} />}
    </>
  );
}

function ItemForm({ item, onClose }: { item?: Item; onClose: () => void }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const [v, setV] = useState({
    kind: item?.kind ?? ("story" as ItemKind),
    title: item?.title ?? "",
    body: item?.body ?? "",
    organisation: item?.organisation ?? "",
    period: item?.period ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const put = (k: keyof typeof v) => (value: string) => {
    setV((x) => ({ ...x, [k]: value }));
    setErrors((e) => ({ ...e, [k]: "", form: "" }));
  };
  return (
    <Modal title={item ? "Edit this item" : "Write one yourself"} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const bad = fieldErrors(ItemInput, v);
          if (bad) return setErrors(bad);
          run(
            () => saveItem(item?.id ?? null, v),
            () => {
              toast("Saved and kept");
              onClose();
            },
            (r) => setErrors(r.fields ?? { form: r.message }),
          );
        }}
      >
        {errors.form && (
          <p className="note badn" role="alert">
            {errors.form}
          </p>
        )}
        <div className="field">
          <label htmlFor="item-kind">Kind</label>
          <select id="item-kind" className="input" value={v.kind} onChange={(e) => put("kind")(e.target.value)}>
            {ItemKind.options.map((k) => (
              <option key={k} value={k}>
                {ITEM_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <Field
          label="Title"
          name="title"
          placeholder="The night payouts ran twice"
          value={v.title}
          onChange={put("title")}
          error={errors.title}
          max={200}
        />
        <Field
          label="What happened"
          name="body"
          area
          rows={5}
          placeholder="What went wrong, what you did, and how it ended"
          value={v.body}
          onChange={put("body")}
          error={errors.body}
          max={4000}
        />
        <Field
          label="Where (optional)"
          name="organisation"
          placeholder="Company or team"
          value={v.organisation}
          onChange={put("organisation")}
          error={errors.organisation}
          max={160}
        />
        <Field
          label="When (optional)"
          name="period"
          placeholder="2021 to 2026"
          value={v.period}
          onChange={put("period")}
          error={errors.period}
          max={60}
        />
        <div className="btns">
          <button className="btn primary" type="submit" disabled={busy}>
            {busy && <Spinner />} Save
          </button>
          <button className="btn" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}

const STATUS = {
  queued: ["Waiting to start", "plain"],
  sorting: ["Sorting", ""],
  ready: ["Done", "okc"],
  failed: ["Did not work", "warnc"],
} as const;
export function Imports({ imports }: { imports: ImportRecord[] }) {
  const router = useRouter();
  const { busy, run } = useJob();
  const working = imports.some((i) => i.status === "queued" || i.status === "sorting");
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(t);
  }, [working, router]);
  return (
    <section className="card stack" aria-labelledby="from">
      <h2 id="from">Where it came from</h2>
      {imports.length ? (
        <ul className="rows" aria-live="polite">
          {imports.map((i) => (
            <li key={i.id} className="stack tight" style={{ gap: 4 }}>
              <div className="row">
                <h3 className="wrap">{i.label}</h3>
                <span className={`chip ${STATUS[i.status][1]}`}>{STATUS[i.status][0]}</span>
              </div>
              <p className="mut small">
                <Day at={i.createdAt} />
                {i.status === "ready" && `. ${i.itemCount} new ${i.itemCount === 1 ? "item" : "items"}`}
              </p>
              {i.problem && <p className="small">{i.problem}</p>}
              {i.status === "failed" && (
                <button type="button" className="btn" disabled={busy} onClick={() => run(() => retryImport(i.id))}>
                  {busy && <Spinner />} Try again
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mut">Nothing added yet.</p>
      )}
    </section>
  );
}

export function DeleteMemory() {
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  return (
    <section className="card stack">
      <h2>Delete all my memory</h2>
      <p className="mut">
        Removes every item, the cues made from it and every shared CV. Your practices and saved answers stay.
      </p>
      <button
        type="button"
        className="btn danger"
        disabled={busy}
        onClick={async () => {
          if (
            await confirm({
              title: "Delete all your memory?",
              body: "Every item, the cues made from it and every shared CV go for good. Your practices and saved answers stay. This cannot be undone.",
              yes: "Delete it all",
              danger: true,
            })
          )
            run(forgetEverything, () => toast("Your memory is deleted"));
        }}
      >
        {busy ? <Spinner /> : <Trash2 size={17} aria-hidden />} Delete all my memory
      </button>
    </section>
  );
}
