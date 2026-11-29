"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { CodeEditor } from "@/components/tasks/CodeEditor";
import { FrontendPreview } from "@/components/tasks/FrontendTask";
import { configOf, type ItemKind } from "@/content/assessments";
import { LANG_LABEL, LANGS, starterFor, type CodeConfig, type Lang } from "@/content/code-task";
import { PART_INFO, PARTS, ruleText, type Part, type Rule, type SystemConfig } from "@/content/system-design";

/*
 * The builder's settings for task questions (canvas B1, B4, B5, B6, C2): tests and starter code for coding, starter
 * files for front-end, studio or critique for design, the parts and rules for system design, and the length of a
 * recorded answer. The server checks everything again when the question is saved (content/assessments.ts).
 */

type Cfg = Record<string, unknown>;
const safe = <K extends "code" | "frontend" | "design" | "system" | "recording">(k: K, raw: Cfg | undefined) => {
  try {
    return configOf(k, raw ?? {});
  } catch {
    return null;
  }
};

export function TaskSettings({
  kind,
  config,
  onChange,
}: {
  kind: ItemKind;
  config: Cfg | undefined;
  onChange: (c: Cfg) => void;
}) {
  if (kind === "code") return <CodeSettings raw={config} onChange={onChange} />;
  if (kind === "frontend") return <FrontendSettings raw={config} onChange={onChange} />;
  if (kind === "design") {
    const c = safe("design", config) ?? { mode: "studio" as const, device: "phone" as const, maxFrames: 3 };
    return (
      <div className="hr-two">
        <label className="hr-field">
          How they answer
          <select className="sp-input" value={c.mode} onChange={(e) => onChange({ ...c, mode: e.target.value })}>
            <option value="studio">Design screens in the studio</option>
            <option value="critique">Pin problems on a screen you attach</option>
          </select>
        </label>
        {c.mode === "studio" ? (
          <>
            <label className="hr-field">
              Screen size
              <select
                className="sp-input"
                value={c.device}
                onChange={(e) => onChange({ ...c, device: e.target.value })}
              >
                <option value="phone">Phone (390 × 844)</option>
                <option value="tablet">Tablet (820 × 1180)</option>
                <option value="desktop">Desktop (1280 × 800)</option>
              </select>
            </label>
            <label className="hr-field">
              Most screens they can make
              <input
                className="sp-input"
                type="number"
                min={1}
                max={6}
                value={c.maxFrames}
                placeholder="3"
                onChange={(e) => onChange({ ...c, maxFrames: Math.min(6, Math.max(1, Number(e.target.value) || 1)) })}
              />
            </label>
          </>
        ) : (
          <span className="hr-fine" style={{ alignSelf: "end" }}>
            Save the question, then attach the screen (a PNG or JPEG) below. They tap where each problem is and write a
            note.
          </span>
        )}
      </div>
    );
  }
  if (kind === "system") return <SystemSettings raw={config} onChange={onChange} />;
  if (kind === "recording") {
    const c = safe("recording", config) ?? { media: "video" as const, maxSeconds: 90, retakes: 2 };
    return (
      <div className="hr-two hr-three">
        <label className="hr-field">
          Answer with
          <select className="sp-input" value={c.media} onChange={(e) => onChange({ ...c, media: e.target.value })}>
            <option value="video">Video and voice</option>
            <option value="audio">Voice only</option>
          </select>
        </label>
        <label className="hr-field">
          Longest answer, seconds
          <input
            className="sp-input"
            type="number"
            min={15}
            max={240}
            value={c.maxSeconds}
            placeholder="90"
            onChange={(e) => onChange({ ...c, maxSeconds: Math.min(240, Math.max(15, Number(e.target.value) || 15)) })}
          />
        </label>
        <label className="hr-field">
          Extra takes allowed
          <input
            className="sp-input"
            type="number"
            min={0}
            max={5}
            value={c.retakes}
            placeholder="2"
            onChange={(e) => onChange({ ...c, retakes: Math.min(5, Math.max(0, Number(e.target.value) || 0)) })}
          />
        </label>
      </div>
    );
  }
  return null;
}

function CodeSettings({ raw, onChange }: { raw: Cfg | undefined; onChange: (c: Cfg) => void }) {
  // Kept loose while editing (a half-typed test is fine); the server checks it on save.
  const c = {
    fn: "solve",
    langs: ["javascript"],
    starter: {},
    tests: [],
    timeoutMs: 2000,
    ...(raw ?? {}),
  } as CodeConfig;
  const [lang, setLang] = useState<Lang>(c.langs[0] ?? "javascript");
  const set = (p: Partial<CodeConfig>) => onChange({ ...c, ...p });
  const toggleLang = (l: Lang) => {
    const langs = c.langs.includes(l) ? c.langs.filter((x) => x !== l) : [...c.langs, l];
    set({ langs: LANGS.filter((x) => langs.includes(x)) });
  };
  const test = (i: number, p: Partial<CodeConfig["tests"][number]>) =>
    set({ tests: c.tests.map((t, k) => (k === i ? { ...t, ...p } : t)) });
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="hr-two">
        <label className="hr-field">
          Function they write
          <input
            className="sp-input"
            value={c.fn}
            maxLength={41}
            placeholder="e.g. totalWithVat"
            onChange={(e) => set({ fn: e.target.value })}
          />
        </label>
        <label className="hr-field">
          Time per test, milliseconds
          <input
            className="sp-input"
            type="number"
            min={100}
            max={5000}
            value={c.timeoutMs}
            placeholder="2000"
            onChange={(e) => set({ timeoutMs: Math.min(5000, Math.max(100, Number(e.target.value) || 100)) })}
          />
        </label>
      </div>
      <div className="hr-field">
        Languages they may use
        <div className="hr-row">
          {LANGS.map((l) => (
            <label key={l} className="hr-check">
              <input type="checkbox" checked={c.langs.includes(l)} onChange={() => toggleLang(l)} /> {LANG_LABEL[l]}
            </label>
          ))}
        </div>
      </div>
      {c.langs.length > 0 && (
        <div className="hr-field">
          Starter code <small>what they see first; leave as is for a plain stub</small>
          <div className="tk-seg" role="radiogroup" aria-label="Starter code language" style={{ justifySelf: "start" }}>
            {c.langs.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={l === lang} onClick={() => setLang(l)}>
                {LANG_LABEL[l]}
              </button>
            ))}
          </div>
          <CodeEditor
            key={lang}
            value={c.starter[lang] ?? starterFor({ fn: c.fn || "solve", starter: {} }, lang)}
            lang={lang}
            onChange={(v) => set({ starter: { ...c.starter, [lang]: v } })}
            label={`Starter code in ${LANG_LABEL[lang]}`}
            minHeight={150}
          />
        </div>
      )}
      <div className="hr-field">
        Tests <small>arguments as a JSON list, e.g. [40000, 7.5]; the expected value as JSON, e.g. 43000</small>
        <div className="tk-tests">
          {c.tests.map((t, i) => (
            <div key={i} className="tk-test-row">
              <input
                className="sp-input"
                value={t.name}
                maxLength={80}
                placeholder="Test name"
                aria-label={`Test ${i + 1} name`}
                onChange={(e) => test(i, { name: e.target.value })}
              />
              <input
                className="sp-input tk-mono"
                value={t.args}
                maxLength={4000}
                placeholder="[2, 3]"
                aria-label={`Test ${i + 1} arguments`}
                onChange={(e) => test(i, { args: e.target.value })}
              />
              <input
                className="sp-input tk-mono"
                value={t.expected}
                maxLength={4000}
                placeholder="5"
                aria-label={`Test ${i + 1} expected value`}
                onChange={(e) => test(i, { expected: e.target.value })}
              />
              <input
                className="sp-input"
                type="number"
                min={0}
                max={100}
                value={t.points}
                placeholder="1"
                aria-label={`Test ${i + 1} weight`}
                onChange={(e) => test(i, { points: Math.max(0, Number(e.target.value) || 0) })}
              />
              <label className="hr-check">
                <input type="checkbox" checked={t.hidden} onChange={(e) => test(i, { hidden: e.target.checked })} />{" "}
                Hidden
              </label>
              <button
                type="button"
                className="hr-mini hr-mini--danger"
                aria-label={`Remove test ${i + 1}`}
                onClick={() => set({ tests: c.tests.filter((_, k) => k !== i) })}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        {c.tests.length < 20 && (
          <button
            type="button"
            className="sp-btn sp-btn--ghost"
            style={{ justifySelf: "start" }}
            onClick={() =>
              set({
                tests: [
                  ...c.tests,
                  { name: `Test ${c.tests.length + 1}`, args: "[]", expected: "null", hidden: false, points: 1 },
                ],
              })
            }
          >
            <Plus size={14} aria-hidden="true" /> Add test
          </button>
        )}
        <span className="hr-fine">
          Visible tests can be run while answering. Hidden tests run only on submit. The mark is the question&apos;s
          points shared by test weight.
        </span>
      </div>
    </div>
  );
}

function FrontendSettings({ raw, onChange }: { raw: Cfg | undefined; onChange: (c: Cfg) => void }) {
  const c = safe("frontend", raw) ?? { html: "", css: "", js: "" };
  const [tab, setTab] = useState<"html" | "css" | "js">("html");
  return (
    <div className="hr-field">
      Starter files <small>what they start from; the preview is what they will see</small>
      <div className="tk-fe">
        <div>
          <div className="tk-tabs" role="tablist" aria-label="Starter files">
            {(["html", "css", "js"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                {k === "js" ? "JavaScript" : k.toUpperCase()}
              </button>
            ))}
          </div>
          <CodeEditor
            key={tab}
            value={c[tab]}
            lang={tab === "js" ? "javascript" : tab}
            onChange={(v) => onChange({ ...c, [tab]: v })}
            label={`Starter ${tab}`}
            minHeight={200}
          />
        </div>
        <FrontendPreview files={c} label="Starter preview" />
      </div>
    </div>
  );
}

function SystemSettings({ raw, onChange }: { raw: Cfg | undefined; onChange: (c: Cfg) => void }) {
  const c: SystemConfig = safe("system", raw) ?? { parts: [], rules: [] };
  const set = (p: Partial<SystemConfig>) => onChange({ ...c, ...p });
  const all = c.parts.length === 0;
  const togglePart = (p: Part) => {
    const base = all ? [...PARTS] : c.parts;
    const next = base.includes(p) ? base.filter((x) => x !== p) : [...base, p];
    set({ parts: next.length === PARTS.length ? [] : PARTS.filter((x) => next.includes(x)) });
  };
  const rule = (i: number, r: Rule) => set({ rules: c.rules.map((x, k) => (k === i ? r : x)) });
  const partSelect = (value: Part, on: (p: Part) => void, label: string) => (
    <select className="sp-input" value={value} aria-label={label} onChange={(e) => on(e.target.value as Part)}>
      {PARTS.map((p) => (
        <option key={p} value={p}>
          {PART_INFO[p].label}
        </option>
      ))}
    </select>
  );
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="hr-field">
        Parts they can use <small>{all ? "all of them" : `${c.parts.length} of ${PARTS.length}`}</small>
        <div className="hr-row" style={{ flexWrap: "wrap" }}>
          {PARTS.map((p) => (
            <label key={p} className="hr-check">
              <input type="checkbox" checked={all || c.parts.includes(p)} onChange={() => togglePart(p)} />{" "}
              {PART_INFO[p].label}
            </label>
          ))}
        </div>
      </div>
      <div className="hr-field">
        Checks <small>shown to them and checked live; you still mark with the guide</small>
        {c.rules.map((r, i) => (
          <div key={i} className="tk-rule">
            <select
              className="sp-input"
              value={r.kind}
              aria-label={`Check ${i + 1} type`}
              onChange={(e) =>
                rule(
                  i,
                  e.target.value === "has"
                    ? { kind: "has", part: "cache", min: 1 }
                    : { kind: e.target.value as "no-edge" | "path", from: "client", to: "database" },
                )
              }
            >
              <option value="has">Must include</option>
              <option value="no-edge">No direct arrow</option>
              <option value="path">Must be able to reach</option>
            </select>
            {r.kind === "has" ? (
              partSelect(r.part, (p) => rule(i, { ...r, part: p }), `Check ${i + 1} part`)
            ) : (
              <>
                {partSelect(r.from, (p) => rule(i, { ...r, from: p }), `Check ${i + 1} from`)}
                <span className="hr-fine">to</span>
                {partSelect(r.to, (p) => rule(i, { ...r, to: p }), `Check ${i + 1} to`)}
              </>
            )}
            <button
              type="button"
              className="hr-mini hr-mini--danger"
              aria-label={`Remove check ${i + 1}`}
              onClick={() => set({ rules: c.rules.filter((_, k) => k !== i) })}
            >
              <Trash2 size={14} aria-hidden="true" />
            </button>
            <span className="hr-fine tk-rule-text">{ruleText(r)}</span>
          </div>
        ))}
        {c.rules.length < 10 && (
          <button
            type="button"
            className="sp-btn sp-btn--ghost"
            style={{ justifySelf: "start" }}
            onClick={() => set({ rules: [...c.rules, { kind: "has", part: "cache", min: 1 }] })}
          >
            <Plus size={14} aria-hidden="true" /> Add check
          </button>
        )}
      </div>
    </div>
  );
}
