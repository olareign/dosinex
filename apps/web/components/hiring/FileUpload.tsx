"use client";

import { Paperclip } from "lucide-react";
import { useRef, useState } from "react";
import { FILE_ACCEPT, FILE_MAX_BYTES } from "@/content/assessment-files";

/**
 * Uploads one file to an assessment question. Used by the recruiter to attach what a question needs, and by the
 * candidate to answer a file task. Says what is happening while it uploads and what went wrong if it fails.
 */
export function FileUpload({
  itemId,
  inviteId,
  label,
  files: initial,
  onUploaded,
  disabled,
}: {
  itemId: string;
  inviteId?: string;
  label: string;
  files: { id: string; name: string; size: number }[];
  onUploaded?: (f: { id: string; name: string; size: number }) => void;
  disabled?: boolean;
}) {
  const [files, setFiles] = useState(initial);
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });
  const input = useRef<HTMLInputElement>(null);
  const upload = async (file: File) => {
    if (file.size > FILE_MAX_BYTES)
      return setState({ busy: false, error: "That file is larger than 4 MB. Save a smaller copy and try again." });
    setState({ busy: true, error: "" });
    const form = new FormData();
    form.set("file", file);
    form.set("itemId", itemId);
    if (inviteId) form.set("inviteId", inviteId);
    try {
      const res = await fetch("/api/assess/file", { method: "POST", body: form });
      const body = (await res.json().catch(() => ({}))) as {
        id?: string;
        name?: string;
        size?: number;
        error?: string;
      };
      if (!res.ok || !body.id)
        return setState({ busy: false, error: body.error ?? "The upload did not finish. Try again." });
      const f = { id: body.id, name: body.name ?? file.name, size: body.size ?? file.size };
      setFiles((x) => (inviteId ? [f] : [f, ...x]));
      onUploaded?.(f);
      setState({ busy: false, error: "" });
    } catch {
      setState({
        busy: false,
        error: "No connection. Your file was not uploaded. Try again when you are back online.",
      });
    }
  };
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {files.map((f) => (
        <a
          key={f.id}
          href={`/api/assess/file/${f.id}`}
          className="hr-choice"
          style={{ textDecoration: "none", color: "inherit" }}
        >
          <Paperclip size={15} aria-hidden="true" />
          <b style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{f.name}</b>
          <span className="hr-fine">{Math.max(1, Math.round(f.size / 1024))} KB · Download</span>
        </a>
      ))}
      <label
        className="sp-btn sp-btn--ghost"
        style={{ justifySelf: "start", cursor: disabled ? "not-allowed" : "pointer" }}
        aria-disabled={disabled}
      >
        <Paperclip size={15} aria-hidden="true" />
        {state.busy ? "Uploading…" : label}
        <input
          ref={input}
          type="file"
          accept={FILE_ACCEPT}
          disabled={disabled || state.busy}
          style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </label>
      <span className="hr-fine">PDF, Word, Excel, PowerPoint, CSV, text or an image, up to 4 MB.</span>
      {state.error && (
        <span className="hr-field-err" role="alert">
          {state.error}
        </span>
      )}
    </div>
  );
}
