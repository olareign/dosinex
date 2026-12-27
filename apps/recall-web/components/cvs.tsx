"use client";

import { type DosinexCv, PageInput, type ShareResult } from "@dosinex/recall";
import { FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { readPage, sendCv, shareCvs } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { useFeedback } from "./feedback";
import { FileButton } from "./file-button";
import { Day, Field, Spinner, useJob } from "./ui";

function useAdded() {
  const { toast } = useFeedback();
  const router = useRouter();
  return (r: ShareResult) => {
    toast(
      r.added
        ? `${r.added} new ${r.added === 1 ? "item" : "items"} to check${r.alreadyKnown ? `. ${r.alreadyKnown} you already had` : ""}`
        : "You already had everything in it",
    );
    router.push(r.added ? "/memory?state=waiting" : "/memory");
  };
}

export function ChooseCvs({ cvs }: { cvs: DosinexCv[] }) {
  const open = cvs.filter((c) => !c.shared || c.changed);
  const [ids, setIds] = useState<string[]>(open.length ? [open[0]!.id] : []);
  const [error, setError] = useState("");
  const { busy, run } = useJob();
  const added = useAdded();
  return (
    <section className="card stack" aria-labelledby="mine">
      <h2 id="mine">Your CVs on Dosinex</h2>
      <div className="stack tight">
        {cvs.map((c) => {
          const done = c.shared && !c.changed;
          return (
            <label key={c.id} className="pick" style={done ? { cursor: "default" } : undefined}>
              <input
                type="checkbox"
                checked={done || ids.includes(c.id)}
                disabled={done}
                onChange={(e) => {
                  setError("");
                  setIds(e.target.checked ? [...ids, c.id] : ids.filter((i) => i !== c.id));
                }}
              />
              <span>
                <h3 className="wrap">{c.name}</h3>
                <span className="mut">
                  {c.jobCompany ? `${c.jobCompany}. ` : ""}Updated <Day at={c.updatedAt} />
                </span>
              </span>
              {c.shared && (
                <span className={`chip ${c.changed ? "warnc" : "okc"}`}>{c.changed ? "Changed since" : "Shared"}</span>
              )}
            </label>
          );
        })}
      </div>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <div className="btns">
        <button
          type="button"
          className="btn primary"
          disabled={busy || !ids.length}
          onClick={() =>
            run(
              () => shareCvs(ids),
              added,
              (r) => setError(r.message),
            )
          }
        >
          {busy && <Spinner />} {ids.length > 1 ? `Share ${ids.length} CVs` : ids.length ? "Share 1 CV" : "All shared"}
        </button>
        <Link className="btn" href="/memory">
          Not now
        </Link>
      </div>
    </section>
  );
}

export function PageAddress() {
  const [address, setAddress] = useState("");
  const [aboutMe, setAboutMe] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, run } = useJob();
  const added = useAdded();
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        const bad = fieldErrors(PageInput, { address, aboutMe });
        if (bad) return setErrors(bad);
        run(
          () => readPage(address, aboutMe),
          added,
          (r) => setErrors(r.fields ?? { address: r.message }),
        );
      }}
    >
      <h2>Use a Dosinex page address</h2>
      <p className="mut">For a page you made with a different email.</p>
      <Field
        label="Page address"
        name="address"
        placeholder="your-name.dosinex.com"
        value={address}
        max={200}
        error={errors.address}
        onChange={(v) => {
          setAddress(v);
          setErrors({});
        }}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={aboutMe}
          onChange={(e) => {
            setAboutMe(e.target.checked);
            setErrors({});
          }}
        />
        This page is about me
      </label>
      {errors.aboutMe && (
        <p className="err" role="alert">
          {errors.aboutMe}
        </p>
      )}
      <div className="btns">
        <button className="btn primary" type="submit" disabled={busy}>
          {busy && <Spinner />} Read this page
        </button>
      </div>
      <p className="mut small">An address gives Recall only what everyone can see.</p>
    </form>
  );
}

export function UploadCv() {
  const { toast } = useFeedback();
  const router = useRouter();
  return (
    <section className="card stack">
      <h2>Upload a CV</h2>
      <p className="mut">
        PDF or Word file, up to 3 MB. It joins your list until you delete it, and Recall sorts what is in it into your
        memory.
      </p>
      <div className="btns">
        <FileButton
          as="cv"
          send={(form) => sendCv(form, true)}
          onSent={({ learned }) => {
            if (!learned || learned.repeated) return toast("Saved in your CVs. Your memory already had it");
            toast("Saved. Recall is sorting it into your memory now");
            router.push("/memory?state=waiting");
          }}
        >
          <FileText size={17} aria-hidden /> Choose a file
        </FileButton>
      </div>
    </section>
  );
}
