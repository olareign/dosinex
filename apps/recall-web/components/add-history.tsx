"use client";

import { type ImportResult, PASTE_MAX, PasteInput } from "@dosinex/recall";
import { Check, Copy, FileText, Link2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { pasteHistory, sendCv, sendFile } from "@/lib/actions";
import { fieldErrors } from "@/lib/fields";
import { useFeedback } from "./feedback";
import { FileButton } from "./file-button";
import { Field, Spinner, useJob } from "./ui";

const SOURCES = ["ChatGPT", "Claude", "Codex", "Another AI app"] as const;

export function AddHistory({ prompt, connect }: { prompt: string; connect: boolean }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");
  const [source, setSource] = useState<(typeof SOURCES)[number]>("ChatGPT");
  const [error, setError] = useState("");
  const sent = (r: ImportResult) => {
    toast(r.repeated ? "You already added this one, so nothing changed" : "Added. Recall is sorting it now");
    router.push("/memory?state=waiting");
  };
  return (
    <div className="two" style={{ alignItems: "start" }}>
      <div className="stack">
        <section className="card stack" aria-labelledby="s1">
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span className="num" aria-hidden>
              1
            </span>
            <h2 id="s1">Ask the AI you already use</h2>
          </div>
          <p className="mut">Paste this into ChatGPT, Claude, Codex or another AI app you have worked with.</p>
          <p className={`prompt ${all ? "all" : ""}`}>{prompt}</p>
          <div className="btns">
            <button
              type="button"
              className="btn primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(prompt);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                } catch {
                  setAll(true);
                  toast("Your browser did not allow copying. Select the words and copy them.", true);
                }
              }}
            >
              {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}{" "}
              {copied ? "Copied" : "Copy the prompt"}
            </button>
            <button type="button" className="btn" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? "Show less" : "Read it all"}
            </button>
          </div>
        </section>
        <section className="card" aria-labelledby="s2">
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const bad = fieldErrors(PasteInput, { text, source });
              if (bad) return setError(bad.text ?? "");
              run(
                () => pasteHistory({ text, source }),
                sent,
                (r) => setError(r.message),
              );
            }}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span className="num" aria-hidden>
                2
              </span>
              <h2 id="s2">Bring the answer back</h2>
            </div>
            <p className="mut">
              The answer comes in one box. Press <b>Copy</b> at the top of that box, then paste it here. If there is no
              box, ask it: “Put that in one code block.”
            </p>
            <div className="field">
              <label htmlFor="source">Where is it from?</label>
              <select
                id="source"
                className="input"
                value={source}
                onChange={(e) => setSource(e.target.value as typeof source)}
              >
                {SOURCES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <Field
              label="What you copied"
              name="text"
              area
              rows={8}
              placeholder="Paste it here"
              value={text}
              max={PASTE_MAX}
              onChange={(v) => {
                setText(v);
                setError("");
              }}
              error={error}
            />
            <div className="btns">
              <button type="submit" className="btn primary" disabled={busy}>
                {busy && <Spinner />} Sort my history
              </button>
              <FileButton as="history" send={sendFile} onSent={sent}>
                <Upload size={17} aria-hidden /> Upload a file
              </FileButton>
            </div>
          </form>
        </section>
      </div>
      <div className="stack">
        {connect && (
          <section className="card stack" aria-labelledby="direct">
            <h2 id="direct">Skip the copying</h2>
            <p className="mut">Connect Claude, ChatGPT or Codex once, and it can send your history here itself.</p>
            <Link className="btn soft" href="/account#apps">
              <Link2 size={17} aria-hidden /> Connect an AI app
            </Link>
          </section>
        )}
        <section className="card stack" aria-labelledby="cv">
          <h2 id="cv">Your CV</h2>
          <p className="mut">Use the ones on your Dosinex page, or send a PDF or Word file.</p>
          <Link className="btn soft" href="/memory/cv">
            <FileText size={17} aria-hidden /> From Dosinex
          </Link>
          <FileButton as="cv" send={(form) => sendCv(form, true)} onSent={(r) => r.learned && sent(r.learned)}>
            <Upload size={17} aria-hidden /> Upload a CV
          </FileButton>
        </section>
        <section className="card stack" aria-labelledby="what">
          <h2 id="what">What happens to it</h2>
          <div>
            <h3>You check every item</h3>
            <p className="mut">
              Recall sorts it into jobs, projects, skills and stories. Nothing is used until you keep it.
            </p>
          </div>
          <div>
            <h3>Files are not stored</h3>
            <p className="mut">
              Recall reads the words and does not keep the file. A CV's words stay in your list until you delete it.
            </p>
          </div>
          <div>
            <h3>Leave secrets out</h3>
            <p className="mut">
              Take out passwords, client names you must protect, and anything private to your employer.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
