"use client";

import { useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/result";
import { Spinner, useJob } from "./ui";

/** Picks one file and sends it straight away. What went wrong shows under the button. */
export function FileButton<T>({
  as,
  lead,
  ready,
  send,
  onSent,
  children,
}: {
  as: "history" | "cv";
  /** The main thing to do on the page. */
  lead?: boolean;
  /** Asked once a file is chosen, before it is sent. False: leave everything as it is. */
  ready?: (form: FormData) => Promise<boolean>;
  /** Sends the form with the file in it. */
  send: (form: FormData) => Promise<Result<T>>;
  onSent: (r: T) => void;
  children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useJob();
  const [error, setError] = useState("");
  const take = async () => {
    const box = input.current;
    const file = box?.files?.[0];
    if (!box || !file) return;
    box.value = "";
    setError("");
    const form = new FormData();
    form.set("file", file);
    if (ready && !(await ready(form))) return;
    run(
      () => send(form),
      onSent,
      (r) => setError(r.message),
    );
  };
  const early = useRef(take);
  // On a slow connection a file can be chosen before the page is listening. It is sent as soon as it is.
  useEffect(() => void early.current(), []);
  return (
    <span style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        className={`btn ${lead ? "primary" : ""}`}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        {busy && <Spinner />} {children}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        aria-label={as === "cv" ? "CV file" : "History file"}
        accept={as === "cv" ? ".pdf,.docx,.txt,.md" : ".txt,.md,.pdf,.docx"}
        onChange={() => void take()}
      />
      {error && (
        <span className="err" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
