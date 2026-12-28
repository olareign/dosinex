"use client";

import { CV_MOST, type SavedCv } from "@dosinex/recall";
import { FileText, Pencil, Radio, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { deleteCv, sendCv } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { FileButton } from "./file-button";
import { Day, Spinner, useJob } from "./ui";
import "./cv-pick.css";

/** Which of their CVs a call follows. A new one can be sent from here, and is chosen at once. */
export function CvPick({
  cvs,
  value,
  onChange,
  error,
}: {
  cvs: SavedCv[];
  value: string | null;
  onChange: (id: string | null) => void;
  error?: string;
}) {
  const id = useId();
  const { toast, confirm } = useFeedback();
  const [all, setAll] = useState(cvs);
  const [choosing, setChoosing] = useState(false);
  const chosen = all.find((c) => c.id === value);
  const open = choosing || !all.length;
  const why = !chosen
    ? ""
    : chosen.id === all[0]?.id
      ? "Your newest CV"
      : chosen.next
        ? "The one your last call used"
        : "";
  return (
    <div className="field cvpick">
      <label htmlFor={open && all.length ? id : undefined}>
        {all.length ? "Answers follow this CV" : "Your CV, so answers follow it"}
      </label>
      {!open ? (
        <div className="cvbox">
          <FileText size={21} aria-hidden />
          <p>
            <b className="wrap">{chosen?.name ?? "No CV"}</b>
            <small className="mut">{chosen ? why : "Answers come from your memory only"}</small>
          </p>
          <button
            type="button"
            className="bare"
            aria-label="Use another CV"
            data-tip="Use another CV"
            data-side="left"
            onClick={() => setChoosing(true)}
          >
            <Pencil size={18} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="cvs">
          {all.length > 0 && (
            <select
              id={id}
              className="input"
              value={value ?? ""}
              onChange={(e) => {
                onChange(e.target.value || null);
                setChoosing(false);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-e` : undefined}
            >
              <option value="">No CV, only my memory</option>
              {all.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <FileButton
            as="cv"
            ready={(form) => makeRoom(all, confirm, form)}
            send={(form) => sendCv(form, false)}
            onSent={({ cv }) => {
              // The list is newest first, and a sixth one took the place of the last.
              setAll((a) => [cv, ...a.filter((x) => x.id !== cv.id)].slice(0, CV_MOST));
              onChange(cv.id);
              setChoosing(false);
              toast(`Answers will follow “${cv.name}”`);
            }}
          >
            <Upload size={17} aria-hidden /> Upload a CV
          </FileButton>
        </div>
      )}
      {error && (
        <p className="err" id={`${id}-e`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** A sixth CV takes the place of the oldest, after a yes. */
async function makeRoom(all: SavedCv[], confirm: ReturnType<typeof useFeedback>["confirm"], form: FormData) {
  const oldest = all.at(-1);
  if (all.length < CV_MOST || !oldest) return true;
  const yes = await confirm({
    title: "Replace your oldest CV?",
    body: `You keep up to ${CV_MOST} CVs. Adding this one deletes “${oldest.name}”, your oldest. To delete a different one, cancel and delete it under CVs in the menu.`,
    yes: "Replace it",
    danger: true,
  });
  if (yes) form.set("replaces", oldest.id);
  return yes;
}

/** Every CV they uploaded: add one, use one on a call, or delete it. A new one is here the moment it is saved. */
export function SavedCvs({ cvs, calls }: { cvs: SavedCv[]; calls: boolean }) {
  const { toast, confirm } = useFeedback();
  const router = useRouter();
  return (
    <>
      <div className="row cvhead">
        <div className="stack tight">
          <h1>CVs</h1>
          <p className="mut">
            {cvs.length} of {CV_MOST} saved
          </p>
        </div>
        <FileButton
          as="cv"
          lead
          ready={(form) => makeRoom(cvs, confirm, form)}
          send={(form) => sendCv(form, true)}
          onSent={({ cv }) => {
            toast(`“${cv.name}” is saved. Recall is also sorting it into your memory`);
            router.refresh();
          }}
        >
          <Upload size={18} aria-hidden /> Upload a CV
        </FileButton>
      </div>
      <section aria-label="CVs you uploaded">
        {cvs.length ? (
          <ul className="rows cvlist">
            {cvs.map((c) => (
              <OneCv key={c.id} cv={c} calls={calls} />
            ))}
          </ul>
        ) : (
          <p className="mut">None yet. Upload the one you sent for the job. PDF or Word, up to 3 MB.</p>
        )}
      </section>
    </>
  );
}
function OneCv({ cv, calls }: { cv: SavedCv; calls: boolean }) {
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  const router = useRouter();
  return (
    <li className="cvrow">
      <FileText size={22} aria-hidden />
      <div>
        <h3 className="wrap">{cv.name}</h3>
        <p className="mut small">
          Added <Day at={cv.createdAt} />
        </p>
      </div>
      <div className="btns">
        {calls && (
          <Link className="btn use" href={`/live?cv=${cv.id}`} aria-label="Use on a call">
            <Radio size={17} aria-hidden /> <span>Use on a call</span>
          </Link>
        )}
        <button
          type="button"
          className="bare"
          data-tip="Delete"
          data-side="left"
          disabled={busy}
          aria-label={`Delete ${cv.name}`}
          onClick={async () => {
            if (
              await confirm({
                title: "Delete this CV?",
                body: `“${cv.name}” is removed from your list and from calls that have not started. What you kept in your memory stays.`,
                yes: "Delete",
                danger: true,
              })
            )
              run(
                () => deleteCv(cv.id),
                () => {
                  toast("CV deleted");
                  router.refresh();
                },
              );
          }}
        >
          {busy ? <Spinner /> : <Trash2 size={18} aria-hidden />}
        </button>
      </div>
    </li>
  );
}
