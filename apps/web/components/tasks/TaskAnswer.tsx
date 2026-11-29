"use client";

import { Play, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addPinAction, rerunCodeAction } from "@/app/(recruit)/recruit/hiring-actions";
import type { AnswerValue } from "@/content/assessments";
import { LANG_LABEL } from "@/content/code-task";
import type { Pin } from "@/content/design-scene";
import { checkRules, type Rule } from "@/content/system-design";
import { CodeEditor } from "./CodeEditor";
import { DesignStudio } from "./DesignStudio";
import { FrontendPreview } from "./FrontendTask";
import { PinBoard } from "./PinBoard";
import { FrameSvg } from "./SceneSvg";
import { SystemDesigner } from "./SystemDesigner";

/*
 * A task answer on the review page (canvas B3, B4, B6, C2): the code with every test's result and "Run tests again",
 * the front-end preview, the design (open the prototype, pin comments for the other reviewers), the system map with
 * its checks, the recording with its transcript. Read-only for the answer itself.
 */

export type ReviewTask =
  | {
      kind: "code";
      tests: { name: string; args: string; expected: string; hidden: boolean }[];
      results: { n: string; p: boolean; e: string; g: string }[] | null;
      runNote: string;
    }
  | { kind: "frontend" }
  | {
      kind: "design";
      mode: "studio" | "critique";
      device: "phone" | "tablet" | "desktop";
      maxFrames: number;
      image: { id: string; name: string } | null;
      pins: { x: number; y: number; note: string; by: string }[];
    }
  | { kind: "system"; parts: string[]; rules: Rule[] }
  | {
      kind: "recording";
      media: "video" | "audio";
      url: string | null;
      transcript: string;
      source: string;
      seconds: number;
    };

export function TaskAnswer({
  inviteId,
  itemId,
  task,
  value,
  canPin,
}: {
  inviteId: string;
  itemId: string;
  task: ReviewTask;
  value: AnswerValue | undefined;
  canPin: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [screen, setScreen] = useState(0);

  const addPin = async (x: number, y: number, note: string) => {
    const r = await addPinAction(inviteId, itemId, x, y, note);
    setMsg(r.ok ? { text: "Pinned. Other reviewers see it.", error: false } : { text: r.error, error: true });
    if (r.ok) router.refresh();
  };
  const note = msg && (
    <p className={msg.error ? "hr-error" : "hr-notice"} role={msg.error ? "alert" : "status"}>
      {msg.text}
    </p>
  );

  if (task.kind === "code") {
    const a = value && "code" in value ? value : null;
    const byName = new Map((task.results ?? []).map((r) => [r.n, r]));
    return (
      <div className="tk-code">
        {a ? (
          <>
            <span className="tk-tag" style={{ justifySelf: "start" }}>
              {LANG_LABEL[a.lang]}
            </span>
            <CodeEditor value={a.code} lang={a.lang} readOnly label="Their code" minHeight={160} />
          </>
        ) : (
          <div className="hr-ans hr-muted">No code was submitted.</div>
        )}
        <section className="tk-term" aria-label="Test results">
          <header>
            <Play size={14} aria-hidden="true" />
            <b>Tests</b>
            {task.results && (
              <span className={`tk-score ${task.results.every((r) => r.p) ? "tk-score--ok" : "tk-score--bad"}`}>
                {task.results.filter((r) => r.p).length} of {task.tests.length} passed
              </span>
            )}
          </header>
          {!task.results && <p className="tk-dim">{task.runNote || "Not run yet."}</p>}
          {task.tests.map((t) => {
            const r = byName.get(t.name);
            return (
              <div
                key={t.name}
                className={`tk-test ${r?.p ? "tk-test--ok" : "tk-test--bad"}${t.args.length + t.expected.length > 40 ? " tk-test--call" : ""}`}
              >
                <b>{r ? (r.p ? "Passed" : "Failed") : "—"}</b>
                <span>
                  {t.name}
                  {t.hidden ? " (hidden)" : ""}
                </span>
                <span className="tk-dim">
                  ({t.args.replace(/^\[|\]$/g, "")}) → {t.expected}
                </span>
                {r && !r.p && <code className="tk-why">{r.e || `Got ${r.g || "nothing"}`}</code>}
              </div>
            );
          })}
        </section>
        {a && (
          <button
            type="button"
            className="sp-btn sp-btn--ghost"
            style={{ justifySelf: "start" }}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await rerunCodeAction(inviteId, itemId);
                setMsg(
                  r.ok
                    ? { text: "Tests run again. The automatic mark is updated.", error: false }
                    : { text: r.error, error: true },
                );
                if (r.ok) router.refresh();
              })
            }
          >
            <RotateCcw size={14} aria-hidden="true" /> {pending ? "Running…" : "Run tests again"}
          </button>
        )}
        {note}
      </div>
    );
  }

  if (task.kind === "frontend") {
    const files = value && "files" in value ? value.files : null;
    if (!files) return <div className="hr-ans hr-muted">No answer.</div>;
    return (
      <div className="tk-fe">
        <div style={{ display: "grid", gap: 8 }}>
          <CodeEditor value={files.html} lang="html" readOnly label="Their HTML" minHeight={120} />
          <CodeEditor value={files.css} lang="css" readOnly label="Their CSS" minHeight={100} />
          {files.js.trim() && (
            <CodeEditor value={files.js} lang="javascript" readOnly label="Their JavaScript" minHeight={100} />
          )}
        </div>
        <FrontendPreview files={files} label="Their result" />
      </div>
    );
  }

  if (task.kind === "design") {
    if (task.mode === "critique") {
      const theirs = value && "pins" in value ? value.pins : [];
      return (
        <div style={{ display: "grid", gap: 10 }}>
          {task.image ? (
            <PinBoard label="Their pins on the screen" pins={theirs}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a private file served by our own checked route */}
              <img src={`/api/assess/file/${task.image.id}`} alt={task.image.name} />
            </PinBoard>
          ) : (
            <div className="hr-ans hr-muted">No screen was attached to this question.</div>
          )}
          {!theirs.length && <div className="hr-ans hr-muted">No pins were placed.</div>}
          {task.pins.length > 0 && (
            <div className="hr-ans">
              <b>Reviewer comments</b>
              <ol style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {task.pins.map((p, i) => (
                  <li key={i}>
                    {p.note} <span className="hr-fine">· {p.by}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      );
    }
    const scene = value && "scene" in value ? value.scene : null;
    if (!scene) return <div className="hr-ans hr-muted">Nothing was designed.</div>;
    const f = scene.frames[Math.min(screen, scene.frames.length - 1)]!;
    const pins: (Pin & { by: string })[] = task.pins;
    return (
      <div style={{ display: "grid", gap: 10 }}>
        <div className="ds-screens" role="tablist" aria-label="Their screens">
          {scene.frames.map((fr, i) => (
            <button key={fr.id} type="button" role="tab" aria-selected={i === screen} onClick={() => setScreen(i)}>
              {fr.name}
            </button>
          ))}
        </div>
        <div className="tk-review-design">
          <PinBoard
            label={canPin ? `${f.name}. Tap a spot to pin a comment for the other reviewers.` : f.name}
            pins={pins
              .filter((p) => p.note.startsWith(`[${f.id}] `))
              .map((p) => ({ ...p, note: p.note.slice(f.id.length + 3) }))}
            onAdd={canPin ? (x, y, n) => addPin(x, y, `[${f.id}] ${n}`) : undefined}
            tone="reviewer"
          >
            <FrameSvg frame={f} shapes={scene.shapes.filter((s) => s.frame === f.id)} />
          </PinBoard>
        </div>
        {note}
        <details>
          <summary className="tk-fine">Open the prototype and layers</summary>
          <DesignStudio config={{ device: task.device, maxFrames: task.maxFrames }} value={scene} readOnly />
        </details>
      </div>
    );
  }

  if (task.kind === "system") {
    const map = value && "map" in value ? value.map : null;
    if (!map) return <div className="hr-ans hr-muted">No map was drawn.</div>;
    const checks = checkRules(map, task.rules);
    return (
      <div style={{ display: "grid", gap: 8 }}>
        {checks.length > 0 && (
          <span className="hr-fine">
            {checks.filter((c) => c.ok).length} of {checks.length} checks met
          </span>
        )}
        <SystemDesigner parts={[]} rules={task.rules} value={map} readOnly />
      </div>
    );
  }

  // Recording
  const rec = value && "mediaId" in value ? value : null;
  if (!rec?.mediaId) return <div className="hr-ans hr-muted">No recording was kept.</div>;
  const words = task.transcript || rec.transcript;
  return (
    <div className="rc">
      <div className={`rc-stage${task.media === "audio" ? " rc-stage--audio" : ""}`}>
        {task.url ? (
          task.media === "video" ? (
            <video src={task.url} controls playsInline preload="metadata" className="rc-video" />
          ) : (
            <audio src={task.url} controls preload="metadata" />
          )
        ) : (
          <p className="tk-dim">The recording cannot be played right now. Reload the page.</p>
        )}
      </div>
      <span className="hr-fine">
        {task.seconds ? `${task.seconds} seconds · ` : ""}
        {rec.takes ? `kept take ${rec.takes}` : ""}
      </span>
      <div className="rc-trans">
        <b className="tk-fine">
          Transcript{" "}
          {words
            ? task.transcript
              ? task.source === "whisper"
                ? "· made by Dosinex"
                : ""
              : "· written by their browser while they spoke"
            : ""}
        </b>
        <p>{words || <span className="tk-dim">No transcript. Watch the recording to mark it.</span>}</p>
      </div>
    </div>
  );
}
