"use client";

import { Monitor, RotateCcw, Smartphone } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { FrontendAnswer } from "@/content/assessments";
import { CodeEditor } from "./CodeEditor";
import type { PublicTask } from "./public-config";

/*
 * A front-end task (canvas B2b): HTML, CSS and JavaScript tabs beside a live preview. The preview is a sealed frame:
 * it runs the person's code on its own blank origin, with no way to reach this page, Dosinex or the network.
 */

type Files = FrontendAnswer["files"];
const TABS = [
  { k: "html", label: "HTML" },
  { k: "css", label: "CSS" },
  { k: "js", label: "JavaScript" },
] as const;

/** The document the preview frame shows. A content policy inside it blocks every request out. */
export function previewDoc(f: Files): string {
  const js = f.js.replace(/<\/script/gi, "<\\/script");
  const style = f.css.replace(/<\/style/gi, "<\\/style");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:"><style>${style}</style></head><body>${f.html}<script>${js}</script></body></html>`;
}

export function FrontendPreview({ files, label = "Preview" }: { files: Files; label?: string }) {
  const [width, setWidth] = useState<"phone" | "wide">("phone");
  const [doc, setDoc] = useState(() => previewDoc(files));
  const [n, setN] = useState(0);
  // Typing does not reload the frame on every key: it waits for a short pause.
  useEffect(() => {
    const t = setTimeout(() => setDoc(previewDoc(files)), 500);
    return () => clearTimeout(t);
  }, [files]);
  return (
    <div className="tk-preview">
      <div className="tk-bar">
        <b className="tk-fine">{label}</b>
        <span style={{ flex: 1 }} />
        <div className="tk-seg" role="radiogroup" aria-label="Preview width">
          <button type="button" role="radio" aria-checked={width === "phone"} onClick={() => setWidth("phone")}>
            <Smartphone size={14} aria-hidden="true" /> Phone
          </button>
          <button type="button" role="radio" aria-checked={width === "wide"} onClick={() => setWidth("wide")}>
            <Monitor size={14} aria-hidden="true" /> Wide
          </button>
        </div>
        <button type="button" className="tk-icon" onClick={() => setN((x) => x + 1)} aria-label="Reload the preview">
          <RotateCcw size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={`tk-stage tk-stage--${width}`}>
        <iframe key={n} title={label} sandbox="allow-scripts" srcDoc={doc} referrerPolicy="no-referrer" />
      </div>
    </div>
  );
}

export function FrontendTask({
  task,
  value,
  onChange,
  onPasteBlocked,
}: {
  task: Extract<PublicTask, { kind: "frontend" }>;
  value: FrontendAnswer | null;
  onChange: (a: FrontendAnswer) => void;
  onPasteBlocked: () => void;
}) {
  const files = useMemo<Files>(() => value?.files ?? { html: task.html, css: task.css, js: task.js }, [value, task]);
  const [tab, setTab] = useState<keyof Files>("html");
  return (
    <div className="tk-fe">
      <div className="tk-fe-code">
        <div className="tk-tabs" role="tablist" aria-label="Files">
          {TABS.map((t) => (
            <button key={t.k} type="button" role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)}>
              {t.label}
            </button>
          ))}
        </div>
        <CodeEditor
          key={tab}
          value={files[tab]}
          lang={tab === "js" ? "javascript" : tab}
          onChange={(v) => onChange({ files: { ...files, [tab]: v } })}
          onPasteBlocked={onPasteBlocked}
          label={`Your ${TABS.find((t) => t.k === tab)!.label}`}
          minHeight={360}
        />
      </div>
      <FrontendPreview files={files} />
    </div>
  );
}
