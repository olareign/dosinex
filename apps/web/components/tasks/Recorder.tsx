"use client";

import { Check, Mic, RotateCcw, Square, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { mediaTicketAction, myMediaUrlAction } from "@/app/(assess)/assess/actions";
import type { RecordingAnswer } from "@/content/assessments";
import type { PublicTask } from "./public-config";

/*
 * A video or voice answer (canvas C2). Camera or microphone preview, then record up to the time limit, watch it back,
 * and keep it or record again (as many takes as the recruiter allows). While recording, the browser writes a live
 * transcript where it can (Chrome, Edge, Safari); the API can make a better one later. The recording goes straight
 * to the Dosinex API with a five-minute ticket, never through a third party.
 */

type Rec = Extract<PublicTask, { kind: "recording" }>;
type Phase = "idle" | "ready" | "recording" | "review" | "uploading" | "saved";

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
};

function pickType(video: boolean): string {
  const list = video
    ? ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
    : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  return list.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function Recorder({
  inviteId,
  itemId,
  task,
  value,
  onChange,
}: {
  inviteId: string;
  itemId: string;
  task: Rec;
  value: RecordingAnswer | null;
  onChange: (a: RecordingAnswer) => void;
}) {
  const video = task.media === "video";
  const [phase, setPhase] = useState<Phase>(value?.mediaId ? "saved" : "idle");
  const [error, setError] = useState("");
  const [secs, setSecs] = useState(0);
  const [takes, setTakes] = useState(value?.takes ?? 0);
  const [transcript, setTranscript] = useState(value?.transcript ?? "");
  const [blob, setBlob] = useState<{ url: string; data: Blob; seconds: number } | null>(null);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const speech = useRef<SpeechRec | null>(null);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const finalText = useRef("");

  const stopStream = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(
    () => () => {
      stopStream();
      if (tick.current) clearInterval(tick.current);
      speech.current?.stop();
    },
    [],
  );
  useEffect(() => {
    if (phase !== "saved" || !value?.mediaId) return;
    let stale = false;
    void myMediaUrlAction(inviteId, value.mediaId).then((u) => !stale && setSavedUrl(u));
    return () => {
      stale = true;
    };
  }, [phase, value?.mediaId, inviteId]);
  useEffect(() => () => void (blob && URL.revokeObjectURL(blob.url)), [blob]);

  const open = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
      return setError("This browser cannot record. Open the assessment in Chrome, Edge, Firefox or Safari.");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: video ? { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: "user" } : false,
      });
      setPhase("ready");
      requestAnimationFrame(() => {
        if (live.current && stream.current) {
          live.current.srcObject = stream.current;
          void live.current.play().catch(() => undefined);
        }
      });
    } catch {
      setError(`Allow the ${video ? "camera and microphone" : "microphone"} in your browser, then try again.`);
    }
  };

  const start = () => {
    if (!stream.current) return;
    const type = pickType(video);
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream.current, {
      ...(type ? { mimeType: type } : {}),
      videoBitsPerSecond: 300_000,
      audioBitsPerSecond: 64_000,
    });
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    // An event handler (Start recording), never run during render; the rule cannot see that through the helper.
    // eslint-disable-next-line react-hooks/purity
    const began = Date.now();
    r.onstop = () => {
      const data = new Blob(chunks, { type: r.mimeType || type || (video ? "video/webm" : "audio/webm") });
      setBlob({ url: URL.createObjectURL(data), data, seconds: Math.round((Date.now() - began) / 1000) });
      setPhase("review");
      stopStream();
    };
    rec.current = r;
    r.start(1000);
    setSecs(0);
    setTakes((t) => t + 1);
    tick.current = setInterval(() => {
      const s = (Date.now() - began) / 1000;
      setSecs(s);
      if (s >= task.maxSeconds) stop();
    }, 250);
    // Live words, where the browser offers it. Nothing is lost when it does not.
    finalText.current = "";
    setTranscript("");
    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (SR) {
      try {
        const sr = new SR();
        sr.continuous = true;
        sr.interimResults = true;
        sr.lang = navigator.language || "en-GB";
        sr.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i]!;
            if (res.isFinal) finalText.current += `${res[0].transcript.trim()} `;
            else interim += res[0].transcript;
          }
          setTranscript(`${finalText.current}${interim}`.trim());
        };
        sr.onerror = () => undefined;
        sr.start();
        speech.current = sr;
      } catch {
        speech.current = null;
      }
    }
    setPhase("recording");
  };

  const stop = () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
    speech.current?.stop();
    speech.current = null;
    if (rec.current?.state === "recording") rec.current.stop();
  };

  const keep = async () => {
    if (!blob) return;
    setPhase("uploading");
    setError("");
    try {
      const t = await mediaTicketAction(inviteId, `recording:${itemId}`);
      if (!t.ok) throw new Error(t.error);
      const res = await fetch(`${t.url}?seconds=${blob.seconds}`, {
        method: "POST",
        headers: { "X-Ticket": t.token, "Content-Type": blob.data.type },
        body: blob.data,
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!res.ok || !body.id) throw new Error(body.message ?? "The recording did not upload. Try again.");
      onChange({ mediaId: body.id, transcript: transcript.slice(0, 20000), takes });
      setPhase("saved");
    } catch (err) {
      setPhase("review");
      setError(
        err instanceof Error && err.message !== "Failed to fetch"
          ? err.message
          : "No connection. Your recording is still here; try again when you are back online.",
      );
    }
  };

  const takesLeft = task.retakes + 1 - takes;
  const again = () => {
    setBlob(null);
    void open();
  };

  return (
    <div className="rc">
      <div className={`rc-stage${video ? "" : " rc-stage--audio"}`}>
        {(phase === "ready" || phase === "recording") && video && (
          <video ref={live} muted playsInline className="rc-video" />
        )}
        {(phase === "ready" || phase === "recording") && !video && (
          <div className="rc-mic" data-on={phase === "recording"}>
            <Mic size={36} aria-hidden="true" />
          </div>
        )}
        {(phase === "review" || phase === "uploading") &&
          blob &&
          (video ? (
            <video src={blob.url} controls playsInline className="rc-video" />
          ) : (
            <audio src={blob.url} controls />
          ))}
        {phase === "saved" &&
          (savedUrl ? (
            video ? (
              <video src={savedUrl} controls playsInline className="rc-video" />
            ) : (
              <audio src={savedUrl} controls />
            )
          ) : (
            <p className="tk-dim">Your recording is saved.</p>
          ))}
        {phase === "idle" && (
          <div className="rc-intro">
            {video ? <Video size={28} aria-hidden="true" /> : <Mic size={28} aria-hidden="true" />}
            <p>
              Answer with {video ? "a short video" : "your voice"}, up to {mmss(task.maxSeconds)}. You can watch it back
              {task.retakes ? ` and record again ${task.retakes === 1 ? "once" : `${task.retakes} times`}` : ""} before
              you keep it.
            </p>
          </div>
        )}
        {phase === "recording" && (
          <span className="rc-rec" aria-live="polite">
            <i /> Recording {mmss(secs)} of {mmss(task.maxSeconds)}
          </span>
        )}
      </div>

      {phase === "recording" && (
        <div className="rc-meter" aria-hidden="true">
          <span style={{ width: `${Math.min(100, (secs / task.maxSeconds) * 100)}%` }} />
        </div>
      )}

      {error && (
        <p className="tk-err" role="alert">
          {error}
        </p>
      )}

      <div className="rc-actions">
        {phase === "idle" && (
          <button type="button" className="sp-btn sp-btn--primary" onClick={open}>
            {video ? <Video size={15} aria-hidden="true" /> : <Mic size={15} aria-hidden="true" />} Turn on the{" "}
            {video ? "camera" : "microphone"}
          </button>
        )}
        {phase === "ready" && (
          <button type="button" className="sp-btn sp-btn--primary" onClick={start}>
            <span className="rc-dot" aria-hidden="true" /> Start recording
          </button>
        )}
        {phase === "recording" && (
          <button type="button" className="sp-btn sp-btn--primary" onClick={stop}>
            <Square size={14} aria-hidden="true" /> Stop
          </button>
        )}
        {(phase === "review" || phase === "uploading") && (
          <>
            <button
              type="button"
              className="sp-btn sp-btn--ghost"
              onClick={again}
              disabled={takesLeft <= 0 || phase === "uploading"}
            >
              <RotateCcw size={14} aria-hidden="true" /> Record again{takesLeft > 0 ? ` (${takesLeft} left)` : ""}
            </button>
            <button type="button" className="sp-btn sp-btn--primary" onClick={keep} disabled={phase === "uploading"}>
              <Check size={15} aria-hidden="true" /> {phase === "uploading" ? "Saving…" : "Keep this take"}
            </button>
          </>
        )}
        {phase === "saved" && (
          <span className="rc-saved">
            <Check size={15} aria-hidden="true" /> Kept. It is sent with your answers.
          </span>
        )}
      </div>

      {(phase === "recording" || phase === "review" || phase === "saved") && (transcript || phase === "recording") && (
        <div className="rc-trans">
          <b className="tk-fine">Transcript {phase === "recording" ? "(as you speak)" : ""}</b>
          <p>{transcript || <span className="tk-dim">Words appear here if your browser can write them down.</span>}</p>
        </div>
      )}
    </div>
  );
}
