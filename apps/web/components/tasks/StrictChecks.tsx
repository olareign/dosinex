"use client";

import { Camera, MonitorUp, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { mediaTicketAction } from "@/app/(assess)/assess/actions";

/*
 * Strict checks during an attempt (canvas C1). When the recruiter asked for them, the person turns on the camera
 * and/or shares their screen before the questions show. A small still is taken every two minutes and sent to the
 * Dosinex API; nothing is recorded continuously and there is no sound. Stills are deleted after 90 days. If the camera
 * stops or the sharing ends, it is recorded (never an automatic fail) and the person is asked to turn it back on.
 */

export const SNAPSHOT_EVERY_MS = 2 * 60_000;

type Need = { camera: boolean; screen: boolean };

/** A small JPEG still from a live stream: at most 640 wide, so each one is a few dozen KB. */
async function still(stream: MediaStream, maxW: number): Promise<Blob | null> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  try {
    await v.play();
    await new Promise((r) => setTimeout(r, 150));
    const scale = Math.min(1, maxW / (v.videoWidth || maxW));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round((v.videoWidth || maxW) * scale));
    c.height = Math.max(1, Math.round((v.videoHeight || maxW * 0.5625) * scale));
    c.getContext("2d")?.drawImage(v, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, "image/jpeg", 0.7));
  } catch {
    return null;
  } finally {
    v.pause();
    v.srcObject = null;
  }
}

async function send(inviteId: string, kind: "camera" | "screen", blob: Blob) {
  const t = await mediaTicketAction(inviteId, kind);
  if (!t.ok) return;
  await fetch(t.url, {
    method: "POST",
    headers: { "X-Ticket": t.token, "Content-Type": "image/jpeg" },
    body: blob,
  }).catch(() => undefined);
}

/**
 * Holds the questions back until every check the recruiter asked for is on, then keeps taking stills. `onStopped`
 * records a camera or screen that stopped.
 */
export function StrictChecks({
  inviteId,
  need,
  onStopped,
  children,
}: {
  inviteId: string;
  need: Need;
  onStopped: (kind: "camera_off" | "screen_off") => void;
  children: React.ReactNode;
}) {
  const cam = useRef<MediaStream | null>(null);
  const scr = useRef<MediaStream | null>(null);
  const [on, setOn] = useState({ camera: false, screen: false });
  const [error, setError] = useState("");
  const preview = useRef<HTMLVideoElement>(null);
  const stopped = useRef(onStopped);
  useEffect(() => {
    stopped.current = onStopped;
  }, [onStopped]);

  const ready = (!need.camera || on.camera) && (!need.screen || on.screen);

  const startCamera = async () => {
    setError("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, facingMode: "user" },
        audio: false,
      });
      cam.current = s;
      s.getVideoTracks()[0]?.addEventListener("ended", () => {
        setOn((o) => ({ ...o, camera: false }));
        stopped.current("camera_off");
      });
      setOn((o) => ({ ...o, camera: true }));
      void still(s, 480).then((b) => b && send(inviteId, "camera", b));
    } catch {
      setError("Allow the camera in your browser to continue. The recruiter asked for it on this assessment.");
    }
  };
  const startScreen = async () => {
    setError("");
    if (!navigator.mediaDevices?.getDisplayMedia)
      return setError("This browser cannot share the screen. Use Chrome, Edge or Firefox on a computer.");
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "monitor" } as MediaTrackConstraints,
        audio: false,
      });
      const surface = s.getVideoTracks()[0]?.getSettings().displaySurface;
      if (surface && surface !== "monitor") {
        s.getTracks().forEach((t) => t.stop());
        return setError("Share your entire screen, not one window or tab.");
      }
      scr.current = s;
      s.getVideoTracks()[0]?.addEventListener("ended", () => {
        setOn((o) => ({ ...o, screen: false }));
        stopped.current("screen_off");
      });
      setOn((o) => ({ ...o, screen: true }));
      void still(s, 960).then((b) => b && send(inviteId, "screen", b));
    } catch {
      setError("Choose your entire screen and press Share to continue.");
    }
  };

  const snap = useCallback(async () => {
    if (cam.current?.active) {
      const b = await still(cam.current, 480);
      if (b) await send(inviteId, "camera", b);
    }
    if (scr.current?.active) {
      const b = await still(scr.current, 960);
      if (b) await send(inviteId, "screen", b);
    }
  }, [inviteId]);

  useEffect(() => {
    if (!ready) return;
    const t = setInterval(() => void snap(), SNAPSHOT_EVERY_MS);
    return () => clearInterval(t);
  }, [ready, snap]);
  useEffect(
    () => () => {
      cam.current?.getTracks().forEach((t) => t.stop());
      scr.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => {
    if (preview.current && cam.current && on.camera) {
      preview.current.srcObject = cam.current;
      void preview.current.play().catch(() => undefined);
    }
  }, [on.camera, ready]);

  if (ready)
    return (
      <>
        {need.camera && <video ref={preview} className="sc-pip" muted playsInline aria-label="Your camera" />}
        {children}
      </>
    );
  return (
    <div className="sc-gate">
      <div className="sc-card">
        <ShieldCheck size={28} aria-hidden="true" />
        <h1>Turn on the checks for this assessment</h1>
        <p>
          The recruiter asked for{" "}
          {need.camera && need.screen
            ? "your camera and a shared screen"
            : need.camera
              ? "your camera"
              : "a shared screen"}
          . A small still is taken every two minutes, with no sound and no continuous recording. Only the recruiter and
          the people marking with them see the stills, and they are deleted after 90 days. Nothing here fails you on its
          own.
        </p>
        <div className="sc-list">
          {need.camera && (
            <button
              type="button"
              className={`sc-step${on.camera ? " sc-step--on" : ""}`}
              onClick={startCamera}
              disabled={on.camera}
            >
              <Camera size={18} aria-hidden="true" />
              <span>
                <b>{on.camera ? "Camera is on" : "Turn on the camera"}</b>
                <small>Face the screen in a lit room</small>
              </span>
            </button>
          )}
          {need.screen && (
            <button
              type="button"
              className={`sc-step${on.screen ? " sc-step--on" : ""}`}
              onClick={startScreen}
              disabled={on.screen}
            >
              <MonitorUp size={18} aria-hidden="true" />
              <span>
                <b>{on.screen ? "Screen is shared" : "Share your entire screen"}</b>
                <small>Pick “Entire screen” when asked</small>
              </span>
            </button>
          )}
        </div>
        {error && (
          <p className="tk-err" role="alert">
            {error}
          </p>
        )}
        <p className="tk-fine tk-dim">
          The timer is already running. The questions appear as soon as the checks are on.
        </p>
      </div>
    </div>
  );
}
