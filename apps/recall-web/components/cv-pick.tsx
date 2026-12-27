"use client";

import { CV_MOST, type SavedCv } from "@dosinex/recall";
import { FileText, Radio, Trash2, Upload } from "lucide-react";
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
  const makeRoom = async (form: FormData) => {
    const oldest = all.at(-1);
    if (all.length < CV_MOST || !oldest) return true;
    const yes = await confirm({
      title: "Replace your oldest CV?",
      body: `You keep up to ${CV_MOST} CVs. Adding this one deletes “${oldest.name}”, your oldest. To choose a different one to delete, cancel and open CVs in the menu.`,
      yes: "Replace it",
      danger: true,
    });
    if (yes) form.set("replaces", oldest.id);
    return yes;
  };
  return (
    <div className="field cvpick">
      <label htmlFor={id}>Your CV for this call (optional)</label>
      <div>
        <select
          id={id}
          className="input"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-e` : `${id}-h`}
        >
          <option value="">{all.length ? "No CV, only my memory" : "No CV yet"}</option>
          {all.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <FileButton
          as="cv"
          ready={makeRoom}
          send={(form) => sendCv(form, false)}
          onSent={({ cv }) => {
            // The list is newest first, and a sixth one took the place of the last.
            setAll((a) => [cv, ...a.filter((x) => x.id !== cv.id)].slice(0, CV_MOST));
            onChange(cv.id);
            toast(`Answers will follow “${cv.name}”`);
          }}
        >
          <Upload size={17} aria-hidden /> Upload a CV
        </FileButton>
      </div>
      {error ? (
        <p className="err" id={`${id}-e`}>
          {error}
        </p>
      ) : (
        <p className="mut small" id={`${id}-h`}>
          Choose the one they have seen, so the answers match it. PDF or Word, up to 3 MB.
        </p>
      )}
    </div>
  );
}

/** Every CV they uploaded: use one again, or delete it. */
export function SavedCvs({ cvs, calls }: { cvs: SavedCv[]; calls: boolean }) {
  return (
    <section className="card stack" aria-labelledby="uploaded">
      <div className="row">
        <h2 id="uploaded">CVs you uploaded</h2>
        <span className="mut">
          {cvs.length} of {CV_MOST}
        </span>
      </div>
      {cvs.length ? (
        <ul className="rows">
          {cvs.map((c) => (
            <OneCv key={c.id} cv={c} calls={calls} />
          ))}
        </ul>
      ) : (
        <p className="mut">None yet. Upload one for each kind of job, then choose it when a call starts.</p>
      )}
    </section>
  );
}
function OneCv({ cv, calls }: { cv: SavedCv; calls: boolean }) {
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  const router = useRouter();
  return (
    <li className="row cvrow">
      <FileText size={22} aria-hidden />
      <div>
        <h3 className="wrap">{cv.name}</h3>
        <p className="mut small">
          Added <Day at={cv.createdAt} />
        </p>
      </div>
      <div className="btns">
        {calls && (
          <Link className="btn" href={`/live?cv=${cv.id}`}>
            <Radio size={17} aria-hidden /> Use on a call
          </Link>
        )}
        <button
          type="button"
          className="btn"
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
          {busy ? <Spinner /> : <Trash2 size={17} aria-hidden />} Delete
        </button>
      </div>
    </li>
  );
}
