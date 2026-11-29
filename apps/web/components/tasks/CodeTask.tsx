"use client";

import { Play, Terminal } from "lucide-react";
import { useState } from "react";
import { runTestsAction } from "@/app/(assess)/assess/actions";
import { LANG_LABEL, type CodeAnswer, type Lang, type RunResult } from "@/content/code-task";
import { CodeEditor } from "./CodeEditor";
import type { PublicTask } from "./public-config";

/*
 * A coding question while it is being answered (canvas B2): the task above, the editor, a language switch, "Run
 * tests" and a terminal with each test's result. Only the visible tests run here; hidden tests run on submit.
 * The code runs on the Dosinex API, never in this browser.
 */

type Code = Extract<PublicTask, { kind: "code" }>;

export function CodeTask({
  inviteId,
  itemId,
  task,
  value,
  onChange,
  onPasteBlocked,
}: {
  inviteId: string;
  itemId: string;
  task: Code;
  value: CodeAnswer | null;
  onChange: (a: CodeAnswer) => void;
  onPasteBlocked: () => void;
}) {
  const lang: Lang = value?.lang ?? task.langs[0]!;
  // Drafts per language, so switching to have a look never throws work away.
  const [drafts, setDrafts] = useState<Partial<Record<Lang, string>>>(() => ({
    ...task.starters,
    ...(value ? { [value.lang]: value.code } : {}),
  }));
  const code = drafts[lang] ?? task.starters[lang] ?? "";
  const [run, setRun] = useState<{
    busy: boolean;
    out: RunResult | null;
    error: string;
    expected: Record<string, string>;
  }>({
    busy: false,
    out: null,
    error: "",
    expected: {},
  });

  const edit = (v: string) => {
    setDrafts((d) => ({ ...d, [lang]: v }));
    onChange({ code: v, lang });
  };
  const switchTo = (l: Lang) => {
    if (l === lang) return;
    onChange({ code: drafts[l] ?? task.starters[l] ?? "", lang: l });
  };
  const runTests = async () => {
    setRun((r) => ({ ...r, busy: true, error: "" }));
    try {
      const r = await runTestsAction(inviteId, itemId, { code, lang });
      if (!r.ok) setRun({ busy: false, out: null, error: r.error, expected: {} });
      else setRun({ busy: false, out: r.run, error: r.run.error, expected: r.expected });
    } catch {
      setRun({
        busy: false,
        out: null,
        error: "No connection. Your code is kept on this device; run the tests again when you are back online.",
        expected: {},
      });
    }
  };

  const passed = run.out?.results.filter((r) => r.pass).length ?? 0;
  return (
    <div className="tk-code">
      <div className="tk-bar">
        {task.langs.length > 1 ? (
          <div className="tk-seg" role="radiogroup" aria-label="Language">
            {task.langs.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={l === lang} onClick={() => switchTo(l)}>
                {LANG_LABEL[l]}
              </button>
            ))}
          </div>
        ) : (
          <span className="tk-tag">{LANG_LABEL[lang]}</span>
        )}
        <span className="tk-fine">
          Write <code>{task.fn}</code>. {task.tests.length} practice {task.tests.length === 1 ? "test" : "tests"}
          {task.hidden ? `, ${task.hidden} more checked when you submit` : ""}.
        </span>
        <span style={{ flex: 1 }} />
        <button
          type="button"
          className="sp-btn sp-btn--primary tk-run"
          onClick={runTests}
          disabled={run.busy || !task.tests.length}
        >
          <Play size={15} aria-hidden="true" /> {run.busy ? "Running…" : "Run tests"}
        </button>
      </div>
      <CodeEditor
        value={code}
        lang={lang}
        onChange={edit}
        onPasteBlocked={onPasteBlocked}
        label={`Your ${LANG_LABEL[lang]} code`}
      />
      <section className="tk-term" aria-live="polite" aria-label="Test output">
        <header>
          <Terminal size={14} aria-hidden="true" />
          <b>Output</b>
          {run.out && run.out.results.length > 0 && (
            <span className={`tk-score${passed === run.out.results.length ? " tk-score--ok" : " tk-score--bad"}`}>
              {passed} of {run.out.results.length} passed
            </span>
          )}
        </header>
        {run.busy && <p className="tk-dim">Running your code against the practice tests…</p>}
        {!run.busy && run.error && <p className="tk-err">{run.error}</p>}
        {!run.busy && !run.out && !run.error && (
          <p className="tk-dim">
            Press Run tests to check your code. Practice tests:{" "}
            {task.tests.map((t) => `${task.fn}(${t.args.replace(/^\[|\]$/g, "")}) → ${t.expected}`).join(" · ") ||
              "none"}
          </p>
        )}
        {!run.busy &&
          run.out?.results.map((r) => (
            <div key={r.name} className={`tk-test${r.pass ? " tk-test--ok" : " tk-test--bad"}`}>
              <b>{r.pass ? "Passed" : "Failed"}</b>
              <span>{r.name}</span>
              <span className="tk-dim">{r.ms} ms</span>
              {!r.pass && (
                <code className="tk-why">
                  {r.error ? r.error : `Expected ${run.expected[r.name] ?? "?"}, got ${r.got || "nothing"}`}
                </code>
              )}
            </div>
          ))}
        {!run.busy && run.out && run.out.logs.length > 0 && <pre className="tk-logs">{run.out.logs.join("\n")}</pre>}
      </section>
    </div>
  );
}
