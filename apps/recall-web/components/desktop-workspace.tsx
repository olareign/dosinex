"use client";

import {
  CALL_KIND,
  CallInput,
  type Call,
  type CallSummary,
  type HoursNow,
  type PassNow,
  type SavedCv,
  type Speed,
  sayExtraScreenshots,
  sayTime,
} from "@dosinex/recall";
import {
  ArrowRight,
  AudioLines,
  Check,
  ChevronDown,
  Eye,
  History,
  Moon,
  Play,
  Settings2,
  Sun,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { deleteCall, sendCv, startCall, workspaceCall, workspaceCvText } from "@/lib/actions";
import { relatedSuggestions } from "@/lib/desktop-suggestions";
import { desktopApp } from "@/lib/ears";
import "./desktop-workspace.css";

type Props = {
  live: boolean;
  cvs: SavedCv[];
  past: CallSummary[];
  last: Call | null;
  finished: Call | null;
  hours: HoursNow;
  /** Free screenshots on the pass. Null: not counted. */
  screenshots: PassNow["screenshots"] | null;
  fields: string[];
};
type Details = {
  cvId: string | null;
  name: string;
  summary: string;
  title: string;
  company: string;
  about: string;
  focus: string[];
};
type Panel = "details" | "speed" | "opacity" | "pass" | "history" | "more" | null;
const speeds: { id: Speed; name: string; detail: string }[] = [
  { id: "fast", name: "Fast", detail: "Shortest wait for spoken questions" },
  { id: "balanced", name: "Balanced", detail: "More time for screenshots and code" },
  { id: "deep", name: "Deep", detail: "Careful answers for hard questions" },
];
const topics = [
  "Tell me about yourself",
  "Strengths and weaknesses",
  "Teamwork",
  "Handling conflict",
  "Why this company",
];
export function DesktopWorkspace({ live, cvs, past: initialPast, last, finished, hours, screenshots, fields }: Props) {
  const [past, setPast] = useState(initialPast);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const [allCvs, setCvs] = useState(cvs);
  const [details, setDetails] = useState<Details>({
    cvId: cvs.find((c) => c.id === last?.cv?.id)?.id ?? cvs.find((c) => c.next)?.id ?? null,
    name: "",
    summary: "",
    title: last?.title ?? "",
    company: "",
    about: "",
    focus: [],
  });
  const [draft, setDraft] = useState(details);
  const [panel, setPanel] = useState<Panel>(null);
  const [step, setStep] = useState(0);
  const [field, setField] = useState("");
  const [role, setRole] = useState("");
  const [draftField, setDraftField] = useState("");
  const [draftRole, setDraftRole] = useState("");
  const [speed, setSpeed] = useState<Speed>("fast");
  const [opacity, setOpacity] = useState(100);
  const [dark, setDark] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Call | null>(null);
  const [tab, setTab] = useState<"remarks" | "talk">("remarks");
  const [ended, setEnded] = useState(finished);
  const root = useRef<HTMLElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const key = useRef("");
  const request = useRef(0);
  useEffect(() => {
    setDark(
      localStorage.getItem("recall-card-theme") === "dark" ||
        (!localStorage.getItem("recall-card-theme") && matchMedia("(prefers-color-scheme: dark)").matches),
    );
    setSpeed((localStorage.getItem("recall-workspace-speed") as Speed) || "fast");
    setOpacity(Number(localStorage.getItem("recall-workspace-opacity")) || 100);
    setField(localStorage.getItem("recall-field") || "");
  }, []);
  useEffect(() => {
    root.current?.setAttribute("data-ready", "true");
    desktopApp()?.post({ workspaceReady: true });
  }, []);
  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(() =>
      desktopApp()?.post({
        quick: { tall: Math.min(900, Math.max(180, Math.ceil(root.current!.getBoundingClientRect().height))) },
      }),
    );
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  const toggle = (p: Panel) => {
    setError("");
    if (p === "details" && panel !== p) {
      setDraft(details);
      setDraftField(field);
      setDraftRole(role);
      setStep(0);
      if (details.cvId && !details.summary) {
        const n = ++request.current;
        void workspaceCvText(details.cvId).then((r) => {
          if (n === request.current && r.ok) setDraft((d) => ({ ...d, summary: r.data.text.slice(0, 4000) }));
        });
      }
    }
    if (p === "history" && panel !== p) {
      setSelected(null);
      setTab("remarks");
      setDeleting(false);
    }
    setPanel(panel === p ? null : p);
  };
  const chooseCv = async (id: string | null) => {
    const n = ++request.current;
    setDraft((d) => ({ ...d, cvId: id, summary: "" }));
    if (!id) return;
    setBusy(true);
    const r = await workspaceCvText(id);
    if (n !== request.current) return;
    setBusy(false);
    if (r.ok) setDraft((d) => ({ ...d, summary: r.data.text.slice(0, 4000) }));
    else setError(r.message);
  };
  const sendFile = async (file?: File) => {
    if (!file) return;
    const oldest = allCvs.at(-1);
    if (allCvs.length >= 5 && oldest && !window.confirm("Replace your oldest CV, " + oldest.name + "?")) return;
    const form = new FormData();
    form.set("file", file);
    if (allCvs.length >= 5 && oldest) form.set("replaces", oldest.id);
    setBusy(true);
    setError("");
    const r = await sendCv(form, false);
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setCvs((c) => [r.data.cv, ...c.filter((x) => x.id !== r.data.cv.id)].slice(0, 5));
    await chooseCv(r.data.cv.id);
  };
  const start = async () => {
    setError("");
    setBusy(true);
    key.current ||= crypto.randomUUID();
    const input = CallInput.safeParse({
      key: key.current,
      kind: last?.kind ?? "interview",
      title: details.title || CALL_KIND.interview,
      company: details.company,
      about: [
        details.name ? "Name: " + details.name : "",
        details.about,
        details.focus.length ? "Focus: " + details.focus.join(", ") : "",
        role ? "Role: " + role : "",
        details.summary ? "CV summary: " + details.summary : "",
      ]
        .filter(Boolean)
        .join("\n"),
      cvId: details.cvId,
      allowed: true,
    });
    if (!input.success) {
      setBusy(false);
      setError(input.error.issues[0]?.message || "Check the call details.");
      return;
    }
    const r = await startCall(input.data);
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      if (r.code === "NEED_PASS") setPanel("pass");
      return;
    }
    localStorage.setItem("recall-field", field);
    localStorage.setItem("recall-workspace-speed", speed);
    setEnded(null);
    if (desktopApp()) desktopApp()!.post({ quick: { open: r.data.id, solid: opacity, dark } });
    else router.push("/live/" + r.data.id);
  };
  const showCall = async (id: string) => {
    setBusy(true);
    setError("");
    const r = await workspaceCall(id);
    setBusy(false);
    if (r.ok) {
      setSelected(r.data);
      setTab("remarks");
    } else setError(r.message);
  };
  const suggestions = relatedSuggestions(
    draft.summary,
    fields,
    past.map((c) => c.title),
  );
  const remove = async () => {
    if (!selected) return;
    setBusy(true);
    const r = await deleteCall(selected.id);
    setBusy(false);
    setDeleting(false);
    if (!r.ok) return setError(r.message);
    setPast((all) => all.filter((c) => c.id !== selected.id));
    setSelected(null);
  };
  const save = () => {
    if (!draft.title.trim() && draft.company.trim()) {
      setError("Add a target job before saving.");
      setStep(1);
      return;
    }
    setDetails(draft);
    setField(draftField);
    setRole(draftRole);
    setPanel(null);
    setError("");
  };
  const theme = () => {
    setDark(!dark);
    localStorage.setItem("recall-card-theme", !dark ? "dark" : "light");
  };
  const pass =
    hours.leftSeconds === null
      ? "Unlimited"
      : hours.state === "none"
        ? "Get a pass"
        : sayTime(hours.leftSeconds) + " left";
  const icon = (label: string, action: () => void, child: React.ReactNode, active = false) => (
    <button
      type="button"
      className={"dw-icon" + (active ? " active" : "")}
      title={label}
      aria-label={label}
      onClick={action}
    >
      {child}
    </button>
  );
  const button = (label: string, p: Panel, child: React.ReactNode) => (
    <button
      type="button"
      className={"dw-chip" + (panel === p ? " active" : "")}
      onClick={() => toggle(p)}
      aria-expanded={panel === p}
    >
      {child}
      <span>{label}</span>
    </button>
  );
  return (
    <section ref={root} className={"dw" + (dark ? " dark" : "")} style={{ opacity: opacity / 100 }}>
      <div className="dw-card">
        <header className="dw-head">
          <span className="dw-space" />
          {icon(
            "Connection",
            () => {
              setError("Recall is ready to connect when you start.");
            },
            <AudioLines size={16} />,
          )}
          {icon(dark ? "Light mode" : "Dark mode", theme, dark ? <Sun size={16} /> : <Moon size={16} />)}
          <button className="dw-meter" onClick={() => toggle("pass")} aria-expanded={panel === "pass"}>
            <b>Pass</b>
            <i>
              <em style={{ width: hours.part * 100 + "%" }} />
            </i>
            <span>{pass}</span>
          </button>
        </header>
        <main className="dw-ready">
          {ended ? (
            <>
              <span className="dw-success">
                <Check size={20} />
              </span>
              <h2>Call ended</h2>
              <p>The call took {sayTime(ended.seconds)}.</p>
              <div className="dw-center">
                <button
                  className="dw-primary"
                  onClick={() => {
                    setPanel("history");
                    setSelected(ended);
                    setTab("remarks");
                  }}
                >
                  See how it went
                </button>
                <button
                  className="dw-secondary"
                  onClick={() => {
                    setEnded(null);
                    setPanel(null);
                  }}
                >
                  New call
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>{details.company ? "Ready for " + details.company : "Ready when you are"}</h2>
              <p>
                {details.title ? details.title + ". " : ""}Add your CV and the job below. Answers come from your own
                work and the role.
              </p>
              <button data-workspace-start className="dw-primary" disabled={!live || busy} onClick={() => void start()}>
                <Play size={15} /> {busy ? "Starting…" : "Start listening"}
              </button>
              <small>
                or press Alt X in any app. By starting, you confirm that notes and AI help are allowed on this call.
              </small>
            </>
          )}
        </main>
        <form
          className="dw-ask"
          onSubmit={(e) => {
            e.preventDefault();
            setError("Start listening before asking a question.");
          }}
        >
          <span>Ask a question</span>
          <span className="dw-space" />
          <kbd>Alt A</kbd>
          <button type="submit">
            <ArrowRight size={15} /> Help me now
          </button>
        </form>
        <footer className="dw-foot">
          <b className="dw-logo" aria-label="Dosinex Recall">
            <img src="/brand/recall.svg" alt="" />
          </b>
          {button(field || "General", "details", <Settings2 size={15} />)}
          {button(speeds.find((s) => s.id === speed)?.name || "Fast", "speed", <Zap size={15} />)}
          {icon("Past calls", () => toggle("history"), <History size={16} />)}
          <span className="dw-space" />
          {button(opacity + "%", "opacity", <Eye size={15} />)}
          {icon("More", () => toggle("more"), <ChevronDown size={16} />)}
        </footer>
      </div>
      {error && (
        <p className="dw-error" role="alert">
          {error}
        </p>
      )}
      {panel && (
        <aside className="dw-panel">
          <div className="dw-panel-head">
            <b>
              {
                {
                  details: "Before your meeting",
                  speed: "Answer speed",
                  opacity: "Opacity",
                  pass: "Your pass",
                  history: "Past calls",
                  more: "More",
                }[panel]
              }
            </b>
            {panel === "details" && <span className="dw-optional">Optional</span>}
            {icon("Close panel", () => setPanel(null), <X size={16} />)}
          </div>
          {panel === "details" && (
            <>
              <div className="dw-tabs">
                {["Resume & projects", "Target job & role", "Interview focus area"].map((s, i) => (
                  <button
                    key={s}
                    className={step === i ? "active" : ""}
                    onClick={() => {
                      setStep(i);
                      setError("");
                    }}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {step === 0 && (
                <div className="dw-form">
                  <label>
                    Your full name
                    <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  </label>
                  <label>
                    Answers follow this CV
                    <select value={draft.cvId ?? ""} onChange={(e) => void chooseCv(e.target.value || null)}>
                      <option value="">No CV, only my memory</option>
                      {allCvs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input
                    ref={upload}
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    hidden
                    onChange={(e) => {
                      void sendFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <button className="dw-secondary" onClick={() => upload.current?.click()} disabled={busy}>
                    <Upload size={14} /> Upload a CV
                  </button>
                  <label>
                    Summary of your CV
                    <textarea
                      value={draft.summary}
                      maxLength={4000}
                      onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                    />
                  </label>
                </div>
              )}
              {step === 1 && (
                <div className="dw-form">
                  <label>
                    Field of work
                    <input list="dw-fields" value={draftField} onChange={(e) => setDraftField(e.target.value)} />
                  </label>
                  <datalist id="dw-fields">
                    {suggestions.fields.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                  <label>
                    Role
                    <input
                      list="dw-roles"
                      value={draftRole}
                      onChange={(e) => {
                        setDraftRole(e.target.value);
                        setDraft({ ...draft, title: e.target.value });
                      }}
                    />
                  </label>
                  <datalist id="dw-roles">
                    {suggestions.roles.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                  <label>
                    Target job
                    <input
                      value={draft.title}
                      maxLength={160}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    />
                  </label>
                  <label>
                    Company
                    <input
                      value={draft.company}
                      maxLength={160}
                      onChange={(e) => setDraft({ ...draft, company: e.target.value })}
                    />
                  </label>
                  <label>
                    Job responsibilities and description
                    <textarea
                      value={draft.about}
                      maxLength={16000}
                      onChange={(e) => setDraft({ ...draft, about: e.target.value })}
                    />
                  </label>
                </div>
              )}
              {step === 2 && (
                <div className="dw-form">
                  <p>Topics from your CV and common interview questions.</p>
                  <div className="dw-center">
                    {[...new Set([...suggestions.topics, ...topics])].map((t) => (
                      <button
                        key={t}
                        className={"dw-secondary" + (draft.focus.includes(t) ? " active" : "")}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            focus: draft.focus.includes(t) ? draft.focus.filter((x) => x !== t) : [...draft.focus, t],
                          })
                        }
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <label>
                    Anything else
                    <input
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && e.currentTarget.value.trim()) {
                          setDraft({ ...draft, focus: [...draft.focus, e.currentTarget.value.trim()] });
                          e.currentTarget.value = "";
                        }
                      }}
                    />
                  </label>
                  <p>{draft.focus.join(", ")}</p>
                </div>
              )}
              <div className="dw-actions">
                <small>Step {step + 1} of 3. Save keeps all three steps. All optional.</small>
                <span className="dw-space" />
                <button className="dw-secondary" onClick={() => setPanel(null)}>
                  Cancel
                </button>
                <button className="dw-primary" disabled={busy} onClick={save}>
                  Save
                </button>
              </div>
            </>
          )}
          {panel === "speed" &&
            speeds.map((s) => (
              <button
                key={s.id}
                className={"dw-option" + (speed === s.id ? " active" : "")}
                onClick={() => {
                  setSpeed(s.id);
                  localStorage.setItem("recall-workspace-speed", s.id);
                  setPanel(null);
                }}
              >
                <Zap size={16} />
                <span>
                  <b>{s.name}</b>
                  <small>{s.detail}</small>
                </span>
                {speed === s.id && <Check size={16} />}
              </button>
            ))}
          {panel === "opacity" && (
            <label className="dw-form">
              Opacity {opacity}%
              <input
                type="range"
                min="40"
                max="100"
                value={opacity}
                onChange={(e) => {
                  setOpacity(+e.target.value);
                  localStorage.setItem("recall-workspace-opacity", e.target.value);
                }}
              />
            </label>
          )}
          {panel === "pass" && (
            <div className="dw-form">
              <h3>{pass}</h3>
              <p>
                {sayTime(hours.usedSeconds)} used of {sayTime(hours.ofSeconds)}.
              </p>
              {screenshots && (
                <p>
                  Free screenshots: {screenshots.left} of {screenshots.of} left.
                </p>
              )}
              <p>
                {screenshots?.minutes
                  ? `Time counts while listening. ${sayExtraScreenshots(screenshots.minutes)}`
                  : "Time counts only while listening. It stops when the connection is lost."}
              </p>
              <button className="dw-primary" onClick={() => window.open("/plan", "_blank")}>
                Buy more pass
              </button>
            </div>
          )}
          {panel === "history" && (
            <div className="dw-history">
              <div>
                {past.length ? (
                  past.map((c) => (
                    <button
                      key={c.id}
                      className={"dw-option" + (selected?.id === c.id ? " active" : "")}
                      onClick={() => void showCall(c.id)}
                    >
                      <span>
                        <b>{c.title}</b>
                        <small>{c.company || new Date(c.createdAt).toLocaleDateString()}</small>
                      </span>
                    </button>
                  ))
                ) : (
                  <p>No past calls yet.</p>
                )}
              </div>
              {selected && (
                <article>
                  <h3>{selected.title}</h3>
                  <div className="dw-tabs">
                    <button className={tab === "remarks" ? "active" : ""} onClick={() => setTab("remarks")}>
                      How it went
                    </button>
                    <button className={tab === "talk" ? "active" : ""} onClick={() => setTab("talk")}>
                      Conversation
                    </button>
                  </div>
                  {deleting ? (
                    <div className="dw-actions">
                      <span>Delete this call and its conversation?</span>
                      <button className="dw-secondary" onClick={() => setDeleting(false)}>
                        Cancel
                      </button>
                      <button className="dw-primary" disabled={busy} onClick={() => void remove()}>
                        Delete
                      </button>
                    </div>
                  ) : (
                    <button className="dw-secondary" onClick={() => setDeleting(true)}>
                      Delete call
                    </button>
                  )}
                  {tab === "remarks" ? (
                    selected.remarks ? (
                      <>
                        <h4>{selected.remarks.headline}</h4>
                        {[...selected.remarks.well, ...selected.remarks.improve].map((p, i) => (
                          <p key={i}>
                            <b>{p.title}</b> {p.detail}
                          </p>
                        ))}
                      </>
                    ) : (
                      <p>Remarks are not ready yet.</p>
                    )
                  ) : selected.talk?.lines.length ? (
                    selected.talk.lines.map((l, i) => (
                      <p key={i}>
                        <b>{l.who === "me" ? "You" : l.who === "them" ? "Interviewer" : "Call"} </b>
                        {l.text}
                      </p>
                    ))
                  ) : (
                    <p>No conversation saved.</p>
                  )}
                </article>
              )}
            </div>
          )}
          {panel === "more" && (
            <div className="dw-form">
              <button className="dw-secondary" onClick={() => toggle("history")}>
                <History size={15} /> Past calls
              </button>
              <p>Shortcuts in any app</p>
              <p>Alt X Start or end · Alt A Help · Alt S Screenshot · Alt P Pause · Alt W Minimize or open</p>
              <button className="dw-secondary" onClick={theme}>
                {dark ? <Sun size={15} /> : <Moon size={15} />} Change appearance
              </button>
            </div>
          )}
        </aside>
      )}
    </section>
  );
}
