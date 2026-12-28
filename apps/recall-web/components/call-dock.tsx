"use client";

import {
  AppWindow,
  Camera,
  ChevronDown,
  ChevronUp,
  CircleQuestionMark,
  Images,
  Keyboard,
  Pause,
  Phone,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
  /** What it does. Shown when pointed at, and read out. */
  name: string;
  Icon: typeof Pause;
  press: () => void;
  letter?: string;
  kind?: "hang" | "floater";
  on?: boolean;
  busy?: boolean;
};
function One({ name, Icon, press, letter, kind, on, busy }: Button) {
  const say = usePress();
  const tip = letter ? `${name} (${say(letter)})` : name;
  return (
    <button
      type="button"
      className={kind}
      disabled={busy}
      aria-pressed={on}
      aria-label={name}
      data-tip={tip}
      onClick={press}
    >
      {busy ? <Spinner /> : <Icon size={18} strokeWidth={1.75} aria-hidden />}
    </button>
  );
}

const FOLDED = "recall-controls";
/** Slim controls that fold away to one small button. The shortcuts keep working either way. */
export function Dock(p: {
  /** Listening or paused. Otherwise only ending is left. */
  on: boolean;
  paused: boolean;
  ending: boolean;
  shots: boolean;
  /** Only the made-up interviewer has a voice to turn off. */
  voice?: { off: boolean; toggle: () => void } | undefined;
  type?: { open: boolean; toggle: () => void } | undefined;
  float?: { open: boolean; toggle: () => void } | undefined;
  help: () => void;
  shot: () => void;
  pause: () => void;
  end?: () => void;
}) {
  const say = usePress();
  const [folded, setFolded] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setFolded(localStorage.getItem(FOLDED) === "folded");
      } catch {
        // Then they start open.
      }
    });
    return () => clearTimeout(t);
  }, []);
  const fold = (to: boolean) => {
    setFolded(to);
    try {
      localStorage.setItem(FOLDED, to ? "folded" : "open");
    } catch {
      // The choice lasts for this call.
    }
  };
  if (folded)
    return (
      <div className="cs-dock">
        <button
          type="button"
          className="cs-unfold"
          aria-expanded={false}
          aria-label="Show the controls"
          data-tip="Show the controls"
          onClick={() => fold(false)}
        >
          <ChevronUp size={18} aria-hidden />
        </button>
      </div>
    );
  return (
    <div className="cs-dock">
      <div className="calldock" role="toolbar" aria-label="Call controls">
        {p.on && (
          <>
            <button
              type="button"
              className="primaryc"
              aria-label="Help me now"
              title={`Help me now (${say("A")})`}
              onClick={p.help}
            >
              <CircleQuestionMark size={18} strokeWidth={1.75} aria-hidden /> <span className="long">Help me now</span>
              <span className="short">Help</span>
            </button>
            {p.shots && <One name="Screenshot" Icon={Camera} press={p.shot} letter="S" />}
            {p.type && <One name="Type a question" Icon={Keyboard} press={p.type.toggle} on={p.type.open} />}
            <One name={p.paused ? "Carry on" : "Pause"} Icon={p.paused ? Play : Pause} press={p.pause} letter="P" />
            {p.voice && (
              <One
                name="Turn the interviewer’s voice off"
                Icon={p.voice.off ? VolumeX : Volume2}
                press={p.voice.toggle}
                on={p.voice.off}
              />
            )}
            {p.float && (
              <One
                name={p.float.open ? "Close the floating window" : "Float over other apps"}
                Icon={AppWindow}
                press={p.float.toggle}
                on={p.float.open}
                letter="W"
                kind="floater"
              />
            )}
          </>
        )}
        {p.end && <One name="End" Icon={Phone} press={p.end} kind="hang" busy={p.ending} />}
        {p.on && (
          <button
            type="button"
            className="fold"
            aria-expanded
            aria-label="Fold the controls away"
            data-tip="Fold the controls away"
            onClick={() => fold(true)}
          >
            <ChevronDown size={18} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

/** Which keys there are, and a way to turn them off. */
export function Keys() {
  const [on, set] = useKeysWanted();
  const everywhere = useSyncExternalStore(
    never,
    () => desktopApp()?.quick === true,
    () => false,
  );
  const mac = useSyncExternalStore(never, isMac, () => false);
  const all = everywhere ? APP_KEYS : CALL_KEYS.map(({ key, text }) => ({ key, text }));
  return (
    <section className="plain keys" aria-labelledby="keys">
      <div className="row">
        <h2 id="keys">Shortcuts</h2>
        <button
          type="button"
          role="switch"
          className="switch"
          aria-checked={on}
          aria-label="Use shortcuts"
          onClick={() => set(!on)}
        >
          <i />
        </button>
      </div>
      <dl data-off={!on || undefined}>
        {all.map((k) => (
          <div key={k.key}>
            <dt>
              <kbd>{mac ? "Option" : "Alt"}</kbd> <kbd>{k.key}</kbd>
            </dt>
            <dd>{k.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mut small">
        {everywhere
          ? "These work in every app while Recall is open."
          : "These work during a call, while Recall or its floating window is in front."}
      </p>
    </section>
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
