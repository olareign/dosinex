"use client";

import { DOWNLOADS, PUBLISHED } from "@dosinex/recall/downloads";
import { ArrowRight, Download, Link2, Monitor, Smartphone } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { APP_KEYS } from "@/lib/keys";
import { GetApp } from "./install";
import "./get-recall.css";

type System = "mac" | "windows";
const nothing = () => () => undefined;
const thisSystem = (): System => (/windows/i.test(navigator.userAgent) ? "windows" : "mac");

/** Where people would look for it first, by the name of that shop. */
const STORE: Record<System, string> = { mac: "the App Store", windows: "the Microsoft Store" };

function Way({
  id,
  icon,
  title,
  tag,
  line,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  tag?: ReactNode;
  line: string;
  children: ReactNode;
}) {
  return (
    <section className={`getway is-${id}`} aria-labelledby={`way-${id}`}>
      <div className="wayhead">
        <span className="wayface" aria-hidden>
          {icon}
        </span>
        <div>
          <h2 id={`way-${id}`}>
            {title} {tag}
          </h2>
          <p>{line}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const MAC: ReactNode[] = [
  <>
    Open the downloaded file and drag <b>Dosinex Recall</b> onto <b>Applications</b>.
  </>,
  <>
    Open it from Applications. Your Mac says it could not check the app. Press <b>Done</b>.
  </>,
  <>
    Open <b>System Settings</b>, then <b>Privacy &amp; Security</b>. Scroll down and press <b>Open Anyway</b>.
  </>,
  <>
    Sign in and start a call. Allow the <b>microphone</b>, then turn on Dosinex Recall under{" "}
    <b>Screen &amp; System Audio Recording</b>.
  </>,
  <>Close Recall and open it again. Your Mac asks for all this only once.</>,
];
const WINDOWS: ReactNode[] = [
  <>
    Open the downloaded file. If your browser asks about it first, choose <b>Keep</b>.
  </>,
  <>
    Windows says it protected your PC. Press <b>More info</b>, then <b>Run anyway</b>.
  </>,
  <>
    Recall installs itself and opens. Sign in and start a call. If Windows asks for the <b>microphone</b>, choose{" "}
    <b>Yes</b>.
  </>,
];
const Steps = ({ items }: { items: ReactNode[] }) => (
  <ol className="waysteps">
    {items.map((step, i) => (
      <li key={i}>
        <span>{step}</span>
      </li>
    ))}
  </ol>
);

/** Installing it from start to end. Nothing but the cover loads until the person presses play. */
const Watch = ({ system }: { system: System }) => {
  const name = system === "mac" ? "a Mac" : "Windows";
  return (
    <figure className="watch">
      <figcaption>
        Watch how to install it on {name} <span>About a minute</span>
      </figcaption>
      <video
        key={system}
        controls
        playsInline
        preload="none"
        width={1600}
        height={900}
        poster={`/install/${system}.jpg`}
        src={`/install/${system}.mp4`}
        aria-label={`How to install Dosinex Recall on ${name}`}
      />
    </figure>
  );
};

/** What each key does, in the words of the person's own keyboard. */
const Shortcuts = ({ system }: { system: System }) => (
  <div className="shortcuts">
    <h3>Shortcuts on {system === "mac" ? "Mac" : "Windows"}</h3>
    <dl>
      {APP_KEYS.map((k) => (
        <div key={k.key}>
          <dt>
            <kbd>{system === "mac" ? "Option" : "Alt"}</kbd>
            <kbd>{k.key}</kbd>
          </dt>
          <dd>{k.text}</dd>
        </div>
      ))}
    </dl>
    <p className="aside">
      Hold {system === "mac" ? "Option (⌥)" : "Alt"} and press the letter. They work in every app while Recall is open
      or waiting {system === "mac" ? "at the top of your screen" : "near the clock"}. All but X work during a call only.{" "}
      To move the card, drag its top. To change its size, drag its bottom right corner.
    </p>
  </div>
);

function DesktopWay() {
  const mine = useSyncExternalStore(nothing, thisSystem, (): System => "mac");
  const [chosen, choose] = useState<System | null>(null);
  const system = chosen ?? mine;
  return (
    <Way
      id="desktop"
      icon={<Monitor size={24} />}
      title="Desktop app"
      tag={!PUBLISHED.desktop && <span className="chip warnc">Not available on {STORE[system]}</span>}
      line="For calls in Zoom, Teams or any other app. It hears both sides and keeps your answers on a small card above the call."
    >
      <div className="seg" role="group" aria-label="Your computer">
        {(["mac", "windows"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={system === s} onClick={() => choose(s)}>
            {s === "mac" ? "Mac" : "Windows"}
          </button>
        ))}
      </div>
      {system === "mac" ? (
        <>
          <div className="files">
            <a className="btn primary" href={DOWNLOADS.macApple}>
              <Download size={18} aria-hidden /> Mac with Apple chip
            </a>
            <a className="btn" href={DOWNLOADS.macIntel}>
              <Download size={18} aria-hidden /> Mac with Intel chip
            </a>
          </div>
          <p className="aside">
            Not sure which? Open the Apple menu and choose About This Mac. M1, M2 and later are Apple chips. It needs
            macOS 14.2 or later.
          </p>
          <div className="install">
            <Watch system="mac" />
            <Steps items={MAC} />
          </div>
        </>
      ) : (
        <>
          <div className="files">
            <a className="btn primary" href={DOWNLOADS.windows}>
              <Download size={18} aria-hidden /> Download for Windows
            </a>
          </div>
          <p className="aside">
            For Windows 10 and 11. This is the first Windows version, so tell us if something is off.
          </p>
          <div className="install">
            <Watch system="windows" />
            <Steps items={WINDOWS} />
          </div>
        </>
      )}
      <Shortcuts system={system} />
    </Way>
  );
}

const PhoneWay = () => (
  <Way
    id="phone"
    icon={<Smartphone size={24} />}
    title="Phone"
    line="For practising and reading your cues anywhere. Recall goes on your home screen, with nothing to download."
  >
    <Steps
      items={[
        <>
          On an iPhone, open Recall in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.
        </>,
        <>
          On Android, open Recall in Chrome, tap <b>⋮</b>, then <b>Install app</b>.
        </>,
      ]}
    />
    <GetApp className="btn onphone" phoneOnly>
      Add Recall to this phone
    </GetApp>
  </Way>
);

/** Every way to have Recall, each said plainly. The admin's switches decide which computer ones are offered. */
export function GetRecall({ desktop, connect }: { desktop: boolean; connect: boolean }) {
  return (
    <div className="getways">
      {desktop && <DesktopWay />}
      <PhoneWay />
      {connect && (
        <Link className="getway is-link" href="/account#apps">
          <span className="wayface" aria-hidden>
            <Link2 size={24} />
          </span>
          <span>
            <b>Claude and ChatGPT</b>
            <span>Nothing to download. Connect them from your account to bring in your career history.</span>
          </span>
          <ArrowRight size={20} aria-hidden />
        </Link>
      )}
    </div>
  );
}
