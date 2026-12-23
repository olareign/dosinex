"use client";

import type { ImportResult } from "@dosinex/recall";
import { useRef, useState } from "react";
import { sendFile } from "@/lib/actions";
import { Spinner, useJob } from "./ui";

/** Picks one file and sends it straight away. What went wrong shows under the button. */
export function FileButton({
  as,
  onSent,
  children,
}: {
  as: "history" | "cv";
  onSent: (r: ImportResult) => void;
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useJob();
  const [error, setError] = useState("");
  return (
    <span style={{ display: "grid", gap: 6 }}>
      <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
        {busy && <Spinner />} {children}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={as === "cv" ? "CV file" : "History file"}
        accept={as === "cv" ? ".pdf,.docx,.txt,.md" : ".txt,.md,.pdf,.docx"}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setError("");
          const form = new FormData();
          form.set("file", file);
          form.set("as", as);
          run(
            () => sendFile(form),
            onSent,
            (r) => setError(r.message),
          );
        }}
      />
      {error && (
        <span className="err" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
