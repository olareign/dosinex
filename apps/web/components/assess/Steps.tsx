"use client";

import { BatteryMedium, Check, Monitor, Wifi } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { candidateNoteAction, rateAction, respondAction, startAction } from "@/app/(assess)/assess/actions";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";

/** Accept or decline, after reading what is recorded and ticking that it is understood. */
export function InviteChoice({ inviteId, company }: { inviteId: string; company: string }) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const respond = (accept: boolean) =>
    start(async () => {
      setAsking(false);
      const r = await respondAction(inviteId, accept);
      if (!r.ok) setMsg(r.error);
      router.refresh();
    });
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <label className="ax-cbx">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>I understand what is recorded and I will do this on my own.</span>
      </label>
      <div className="hr-two ax-choice">
        <button type="button" className="sp-btn sp-btn--ghost" onClick={() => setAsking(true)} disabled={pending}>
          Decline
        </button>
        <button
          type="button"
          className="sp-btn sp-btn--primary"
          onClick={() => respond(true)}
          disabled={pending || !agreed}
        >
          {pending ? "Saving…" : "Accept"}
        </button>
      </div>
      {!agreed && <span className="hr-fine">Tick the box above to accept.</span>}
      {msg && (
        <span className="hr-field-err" role="alert">
          {msg}
        </span>
      )}
      <ConfirmDialog
        open={asking}
        title="Decline this assessment?"
        body={`${company} will see that you declined. You cannot take it later.`}
        confirmLabel="Decline"
        pending={pending}
        onCancel={() => setAsking(false)}
        onConfirm={() => respond(false)}
      />
    </div>
  );
}

type Reading = { state: "checking" | "good" | "warn"; title: string; text: string };

function CheckCard({ r, icon }: { r: Reading; icon: React.ReactNode }) {
  return (
    <div className={`hr-card ax-ci${r.state === "warn" ? " ax-ci--w" : ""}`}>
      <span className="ax-ic" style={{ width: 44, height: 44 }}>
        {icon}
      </span>
      <span className="st">
        {r.state === "checking" ? "Checking" : r.state === "good" ? "Ready" : "Fix before you start"}
      </span>
      <b className="big">{r.title}</b>
      <span className="hr-muted">{r.text}</span>
    </div>
  );
}

/** Connection, battery and full screen, read before the timer starts. Warnings never block starting. */
export function DeviceCheck({ inviteId, minutes }: { inviteId: string; minutes: number }) {
  const router = useRouter();
  const [net, setNet] = useState<Reading>({ state: "checking", title: "Connection", text: "Testing your connection…" });
  const [bat, setBat] = useState<Reading>({ state: "checking", title: "Battery", text: "Reading your battery…" });
  const [fs, setFs] = useState<Reading>({ state: "checking", title: "Full screen", text: "Checking your browser…" });
  const [ticks, setTicks] = useState({ tabs: false, quiet: false, charger: false });
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let alive = true;
    void (async () => {
      // Three small requests: how long a round trip takes is what matters for saving answers.
      const times: number[] = [];
      for (let i = 0; i < 3; i++) {
        const t = performance.now();
        const ok = await fetch(`/api/health?ping=${i}`, { cache: "no-store" })
          .then((r) => r.ok)
          .catch(() => false);
        if (!ok) break;
        times.push(performance.now() - t);
      }
      if (!alive) return;
      if (times.length === 0)
        setNet({
          state: "warn",
          title: "Connection",
          text: "We could not reach Dosinex. Check your connection before you start.",
        });
      else {
        const ms = Math.round(times.sort((a, b) => a - b)[Math.floor(times.length / 2)]!);
        setNet(
          ms > 1500
            ? {
                state: "warn",
                title: "Connection",
                text: `Slow: about ${ms} ms a round trip. Answers still save, but move closer to your router if you can.`,
              }
            : {
                state: "good",
                title: "Connection",
                text: `Good: about ${ms} ms a round trip. A ${minutes}-minute test uses very little data.`,
              },
        );
      }
    })();
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
    if (nav.getBattery)
      void nav.getBattery().then((b) => {
        if (!alive) return;
        const pct = Math.round(b.level * 100);
        setBat(
          b.charging || b.level >= 0.5
            ? {
                state: "good",
                title: `Battery ${pct}%`,
                text: b.charging ? "Charging." : `Enough for ${minutes} minutes.`,
              }
            : {
                state: "warn",
                title: `Battery ${pct}%`,
                text: `Not charging. ${minutes} minutes may drain it. Connect your charger before you start.`,
              },
        );
      });
    else
      setTimeout(
        () =>
          alive &&
          setBat({
            state: "warn",
            title: "Battery",
            text: "Your browser does not share the battery level. Plug in your charger to be safe.",
          }),
        0,
      );
    setTimeout(
      () =>
        alive &&
        setFs(
          document.fullscreenEnabled
            ? {
                state: "good",
                title: "Full screen",
                text: "Ready. The test opens in full screen when you press Start.",
              }
            : {
                state: "warn",
                title: "Full screen",
                text: "Your browser does not allow full screen. You can still take the test; keep this window in front.",
              },
        ),
      0,
    );
    return () => {
      alive = false;
    };
  }, [minutes]);

  // Load the test screen in the background while the checks run, so pressing Start opens it at once.
  useEffect(() => {
    router.prefetch(`/assess/${inviteId}`);
  }, [router, inviteId]);

  const go = () => {
    setMsg("");
    // Full screen must be asked for inside the tap itself, but never waited on: some browsers (and embedded browser
    // panes) never settle the request, which left the button on "Starting…" for good. The test screen asks again and
    // records a refusal, so starting does not depend on it.
    document.documentElement.requestFullscreen?.()?.catch(() => undefined);
    start(async () => {
      const r = await startAction(inviteId);
      if (!r.ok) {
        setMsg(r.error);
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
        return;
      }
      const target = `/assess/${inviteId}`;
      router.push(target);
      // The test has started on the server. If the move to the test screen has not happened in a few seconds (a slow
      // network or a stalled transition), go there directly rather than leave the button on "Starting…".
      window.setTimeout(() => {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the fallback when the client router stalls
        if (window.location.pathname !== target) window.location.assign(target);
      }, 8000);
    });
  };

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="ax-checks" aria-label="Device checks" aria-live="polite">
        <CheckCard r={net} icon={<Wifi size={20} aria-hidden="true" />} />
        <CheckCard r={bat} icon={<BatteryMedium size={20} aria-hidden="true" />} />
        <CheckCard r={fs} icon={<Monitor size={20} aria-hidden="true" />} />
      </section>
      <section className="hr-card hr-pad">
        <b style={{ fontSize: "1.05rem" }}>Close everything else</b>
        <span className="hr-muted">
          Close other tabs, windows and apps, and turn off notifications. We cannot see your other tabs, but if your
          screen switches away during the test it is recorded and you will see a warning.
        </span>
        <label className="ax-cbx">
          <input
            type="checkbox"
            checked={ticks.tabs}
            onChange={(e) => setTicks((t) => ({ ...t, tabs: e.target.checked }))}
          />
          <span>I have closed other tabs and apps</span>
        </label>
        <label className="ax-cbx">
          <input
            type="checkbox"
            checked={ticks.quiet}
            onChange={(e) => setTicks((t) => ({ ...t, quiet: e.target.checked }))}
          />
          <span>My notifications are off, or set to Do Not Disturb</span>
        </label>
        <label className="ax-cbx">
          <input
            type="checkbox"
            checked={ticks.charger}
            onChange={(e) => setTicks((t) => ({ ...t, charger: e.target.checked }))}
          />
          <span>
            My charger is connected <small className="hr-fine">· recommended</small>
          </span>
        </label>
      </section>
      {msg && (
        <p className="hr-error" role="alert">
          {msg}
        </p>
      )}
      <div className="hr-row" style={{ justifyContent: "space-between" }}>
        <span className="hr-fine">We read your battery and connection only on this page and during the test.</span>
        <span className="hr-row ax-choice">
          <Link href="/dashboard/assessments" className="sp-btn sp-btn--ghost">
            Not now
          </Link>
          <button
            type="button"
            className="sp-btn sp-btn--primary"
            onClick={go}
            disabled={pending || !ticks.tabs || !ticks.quiet}
          >
            {pending ? "Starting…" : `Start the test · ${minutes} minutes`}
          </button>
        </span>
      </div>
      {(!ticks.tabs || !ticks.quiet) && <span className="hr-fine">Tick the first two boxes to start.</span>}
    </div>
  );
}

const RATING_WORDS = ["Not fair", "Unfair in parts", "Okay", "Fair", "Very fair"] as const;
const STOOD_OUT = [
  "Clear questions",
  "Relevant to the role",
  "Enough time",
  "Too long",
  "A task was unclear",
  "Technical problem",
] as const;

/** "How fair did this feel?" right under the receipt, then on to what happens next. */
export function RateAndContinue({ inviteId, rated }: { inviteId: string; rated: number | null }) {
  const router = useRouter();
  const [rating, setRating] = useState<number | null>(rated);
  const [note, setNote] = useState("");
  const [stood, setStood] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      if (rating !== null && rated === null) {
        // The chips travel with the note, so one tap is enough feedback (the server caps it at 500 characters).
        const full = [stood.length ? `Stood out: ${stood.join(", ")}.` : "", note.trim()].filter(Boolean).join(" ");
        const r = await rateAction(inviteId, rating, full.slice(0, 500));
        if (!r.ok) return setMsg({ text: r.error, error: true });
      }
      router.push(`/dashboard/assessments/${inviteId}?step=next`);
    });
  return (
    <>
      <section
        className="hr-card hr-pad"
        aria-labelledby="fb-h"
        style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.2fr)", alignItems: "center", columnGap: 32 }}
      >
        <div style={{ display: "grid", gap: 4 }}>
          <h2 id="fb-h" style={{ margin: 0, fontSize: "1.1rem" }}>
            How fair did this assessment feel?
          </h2>
          <span className="hr-fine">
            Your rating is anonymous. The hiring team sees only the average, and it helps them write better assessments.
          </span>
        </div>
        <div style={{ display: "grid", gap: 6 }}>
          <div className="ax-rate" role="radiogroup" aria-label="Rate from 1, not fair, to 5, very fair">
            {RATING_WORDS.map((word, k) => (
              <button
                key={word}
                type="button"
                role="radio"
                aria-checked={rating === k + 1}
                aria-label={`${k + 1}, ${word}`}
                disabled={rated !== null}
                onClick={() => setRating(k + 1)}
              >
                {rating === k + 1 && <Check size={14} aria-hidden="true" className="ax-rate-tick" />}
                <b>{k + 1}</b>
                <small>{word}</small>
              </button>
            ))}
          </div>
        </div>
        {rated === null && (
          <div className="hr-field" style={{ gridColumn: "1 / -1" }}>
            What stood out? <small>optional, pick any</small>
            <div className="ax-stood" role="group" aria-label="What stood out">
              {STOOD_OUT.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={stood.includes(c)}
                  onClick={() => setStood((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        {rated === null && (
          <label className="hr-field" style={{ gridColumn: "1 / -1" }}>
            Anything to add?
            <input
              className="sp-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder="e.g. The file task needed more time"
            />
          </label>
        )}
        {msg && (
          <span className={msg.error ? "hr-field-err" : "hr-fine"} role="status" style={{ gridColumn: "1 / -1" }}>
            {msg.text}
          </span>
        )}
      </section>
      <div className="hr-row" style={{ justifyContent: "flex-end" }}>
        <Link href="/dashboard/assessments" className="sp-btn sp-btn--ghost">
          Back to dashboard
        </Link>
        <button type="button" className="sp-btn sp-btn--primary" onClick={send} disabled={pending}>
          {pending
            ? "Sending…"
            : rating !== null && rated === null
              ? "Send and see what happens next →"
              : "See what happens next →"}
        </button>
      </div>
    </>
  );
}

export function CandidateNote({ inviteId, existing }: { inviteId: string; existing: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(existing);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  if (!open && !msg)
    return (
      <button
        type="button"
        className="sp-btn sp-btn--ghost"
        style={{ justifySelf: "start" }}
        onClick={() => setOpen(true)}
      >
        {existing ? "Edit your note for the recruiter" : "Add a note for the recruiter"}
      </button>
    );
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <label className="hr-field">
        Your note
        <textarea
          className="sp-input"
          rows={3}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. A call came in at 11:14 and switched my screen."
        />
      </label>
      <button
        type="button"
        className="sp-btn sp-btn--primary"
        style={{ justifySelf: "start" }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await candidateNoteAction(inviteId, note);
            setMsg(r.ok ? { text: r.notice ?? "Saved.", error: false } : { text: r.error, error: true });
            if (r.ok) setOpen(false);
          })
        }
      >
        <Check size={15} aria-hidden="true" /> {pending ? "Saving…" : "Save note"}
      </button>
      {msg && (
        <span className={msg.error ? "hr-field-err" : "hr-fine"} role="status">
          {msg.text}
        </span>
      )}
    </div>
  );
}
