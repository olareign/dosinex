"use client";

import { AppWindow, Camera, CircleHelp, Images, Pause, Phone, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { desktopApp } from "@/lib/ears";
import { APP_KEYS, CALL_KEYS, isMac, useKeysWanted } from "@/lib/keys";
import { Spinner } from "./ui";

/* The controls of a call, at the bottom in the middle, as on a video call. */

const never = () => () => undefined;
const usePress = () => {
  const mac = useSyncExternalStore(never, isMac, () => false);
  return (key: string) => `${mac ? "Option" : "Alt"} ${key}`;
};

type Button = {
  text: string;
  /** For a phone, where each button gets an equal, narrow place. */
  short?: string;
  Icon: typeof Pause;
  press: () => void;
  letter?: string;
  kind?: "primaryc" | "hang" | "floater";
  /** Said instead of the text when the text alone is not clear. */
  label?: string;
  on?: boolean;
  busy?: boolean;
};
function One({ text, short, Icon, press, letter, kind, label, on, busy }: Button) {
  const say = usePress();
  return (
    <button
      type="button"
      className={kind}
      disabled={busy}
      aria-pressed={on}
      aria-label={label ?? (short && text)}
      title={letter ? `${label ?? text} (${say(letter)})` : (label ?? text)}
      onClick={press}
    >
      <span>{busy ? <Spinner /> : <Icon size={21} aria-hidden />}</span>
      {short ? (
        <>
          <b className="long">{text}</b>
          <b className="short">{short}</b>
        </>
      ) : (
        text
      )}
    </button>
  );
}

export function Dock(p: {
  /** Listening or paused. Otherwise only ending is left. */
  on: boolean;
  paused: boolean;
  ending: boolean;
  shots: boolean;
  /** Only the made-up interviewer has a voice to turn off. */
  voice?: { off: boolean; toggle: () => void } | undefined;
  float?: { open: boolean; toggle: () => void } | undefined;
  help: () => void;
  shot: () => void;
  pause: () => void;
  end?: () => void;
}) {
  const all: Button[] = [
    ...(p.on
      ? [
          {
            text: "Help me now",
            short: "Help me",
            Icon: CircleHelp,
            press: p.help,
            letter: "A",
            kind: "primaryc",
          } satisfies Button,
        ]
      : []),
    ...(p.on && p.shots ? [{ text: "Screenshot", Icon: Camera, press: p.shot, letter: "S" }] : []),
    ...(p.on
      ? [{ text: p.paused ? "Carry on" : "Pause", Icon: p.paused ? Play : Pause, press: p.pause, letter: "P" }]
      : []),
    ...(p.on && p.voice
      ? [
          {
            text: "Voice",
            label: "Turn the interviewer’s voice off",
            Icon: p.voice.off ? VolumeX : Volume2,
            press: p.voice.toggle,
            on: p.voice.off,
          },
        ]
      : []),
    ...(p.on && p.float
      ? [
          {
            text: "Float",
            label: p.float.open ? "Close the floating window" : "Float over other apps",
            Icon: AppWindow,
            press: p.float.toggle,
            on: p.float.open,
            letter: "W",
            kind: "floater",
          } satisfies Button,
        ]
      : []),
    ...(p.end
      ? [
          {
            text: p.ending ? "Ending" : "End",
            Icon: Phone,
            press: p.end,
            kind: "hang",
            busy: p.ending,
          } satisfies Button,
        ]
      : []),
  ];
  return (
    <div className="dockbar">
      <div className={`calldock ${p.on ? "on" : ""}`} role="toolbar" aria-label="Call controls">
        {all.map((b) => (
          // The place, not the words: Pause becomes Carry on in the same button.
          <One key={b.letter ?? b.kind ?? "voice"} {...b} />
        ))}
      </div>
    </div>
  );
}

/** Which keys there are, and a way to turn them off. */
export function Keys() {
  const say = usePress();
  const [on, set] = useKeysWanted();
  const everywhere = useSyncExternalStore(
    never,
    () => desktopApp()?.quick === true,
    () => false,
  );
  return (
    <details className="card keys">
      <summary>Keyboard shortcuts</summary>
      <dl>
        {everywhere && (
          <div>
            <dt>
              <kbd>{say("X")}</kbd>
            </dt>
            <dd>Start a call, or end this one</dd>
          </div>
        )}
        {(everywhere ? [...APP_KEYS.slice(1), ...CALL_KEYS.filter((k) => k.does === "copy")] : CALL_KEYS).map((k) => (
          <div key={k.key}>
            <dt>
              <kbd>{say(k.key)}</kbd>
            </dt>
            <dd>{k.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mut small">
        {everywhere
          ? "They work in every app, even while Recall is out of sight. Copying works on this page only."
          : "They work while this page or the floating window is in front. After clicking in another app, click the floating window first."}
      </p>
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /> <span>Use these shortcuts</span>
      </label>
    </details>
  );
}

/** Where a browser cannot look at a screen, such as on a phone: point the camera at it, or pick a picture. */
export function PictureSheet({ open, close, chosen }: { open: boolean; close: () => void; chosen: (f: File) => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !box.current?.open) box.current?.showModal();
    if (!open && box.current?.open) box.current.close();
  }, [open]);
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    const [f] = e.target.files ?? [];
    e.target.value = "";
    if (f) chosen(f);
  };
  return (
    <dialog ref={box} className="sheet" aria-labelledby="show" onClose={close}>
      <h2 id="show">Show Recall the question</h2>
      <p className="mut">Point your phone at the screen, or pick a screenshot you already have. It is sent at once.</p>
      <label className="btn primary filebtn">
        <Camera size={18} aria-hidden /> Take a photo
        <input type="file" accept="image/*" capture="environment" onChange={take} />
      </label>
      <label className="btn filebtn">
        <Images size={18} aria-hidden /> Choose a picture
        <input type="file" accept="image/*" onChange={take} />
      </label>
      <button type="button" className="btn" onClick={close}>
        Cancel
      </button>
    </dialog>
  );
}
