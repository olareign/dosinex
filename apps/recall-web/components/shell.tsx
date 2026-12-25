"use client";

import {
  BookOpen,
  Copy,
  Download,
  FileText,
  House,
  LogOut,
  type LucideIcon,
  Menu,
  Mic,
  NotebookText,
  Radio,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Star,
  Ticket,
  UserRound,
  Video,
} from "lucide-react";
import { type PlanNow, sayTime } from "@dosinex/recall";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { resetDemo, signOut } from "@/lib/actions";
import { isHere, MENU_KEY, WIDE } from "@/lib/menu";
import { useFeedback } from "./feedback";
import { GetApp } from "./install";
import { Spinner, ThemeButton, useJob } from "./ui";

type Place = { href: string; text: string; Icon: LucideIcon };
const GROUPS: { title?: string; places: Place[] }[] = [
  { places: [{ href: "/home", text: "Home", Icon: House }] },
  {
    title: "Your calls",
    places: [
      { href: "/live", text: "Live calls", Icon: Radio },
      { href: "/practice", text: "Practice", Icon: Mic },
      { href: "/cues", text: "Cues", Icon: NotebookText },
      { href: "/record", text: "Record a video", Icon: Video },
    ],
  },
  {
    title: "Your work",
    places: [
      { href: "/memory", text: "My memory", Icon: BookOpen },
      { href: "/memory?state=kept&kind=story", text: "My stories", Icon: Star },
      { href: "/memory/add", text: "Add history", Icon: Copy },
      { href: "/memory/cv", text: "CVs", Icon: FileText },
    ],
  },
];
/** On a phone. Live is raised in the middle, because it is what Recall is for. The rest is under More. */
const TABS: Place[] = [
  { href: "/home", text: "Home", Icon: House },
  { href: "/practice", text: "Practice", Icon: Mic },
  { href: "/live", text: "Live", Icon: Radio },
  { href: "/memory", text: "Memory", Icon: BookOpen },
];

const AHEAD = new Set(TABS.map((t) => t.href));

/** Without an address it is only the picture, for pages that must not lead elsewhere. */
export function Logo({ href }: { href?: string }) {
  const pictures = (
    <>
      <Image className="l" src="/brand/recall.svg" alt="" width={75} height={33} unoptimized priority />
      <Image className="d" src="/brand/recall-dark.svg" alt="" width={75} height={33} unoptimized priority />
    </>
  );
  return href ? (
    <Link href={href} className="logo" aria-label="Dosinex Recall">
      {pictures}
    </Link>
  ) : (
    <span className="logo" role="img" aria-label="Dosinex Recall">
      {pictures}
    </span>
  );
}

function usePlace() {
  const path = usePathname();
  const q = useSearchParams();
  return { path, state: q.get("state"), kind: q.get("kind") };
}
function Links({ places, toCheck = 0 }: { places: Place[]; toCheck?: number }) {
  const place = usePlace();
  return places.map(({ href, text, Icon }) => (
    // The main places are fetched ahead, so changing between them is instant.
    <Link
      key={href}
      href={href}
      prefetch={AHEAD.has(href) || undefined}
      title={text}
      aria-current={isHere(href, place) ? "page" : undefined}
    >
      <Icon size={20} aria-hidden />
      <span className="words">{text}</span>
      {href === "/memory" && toCheck > 0 && (
        <span className="count">
          {toCheck}
          <span className="sr"> to check</span>
        </span>
      )}
    </Link>
  ));
}

const watchMenu = (cb: () => void) => {
  const seen = new MutationObserver(cb);
  seen.observe(document.documentElement, { attributeFilter: ["data-menu"] });
  const wide = matchMedia(WIDE);
  wide.addEventListener("change", cb);
  return () => {
    seen.disconnect();
    wide.removeEventListener("change", cb);
  };
};
const setMenu = (to: "full" | "small") => {
  document.documentElement.dataset.menu = to;
};
function useMenu() {
  const full = useSyncExternalStore(
    watchMenu,
    () => document.documentElement.dataset.menu !== "small",
    () => true,
  );
  const wide = useSyncExternalStore(
    watchMenu,
    () => matchMedia(WIDE).matches,
    () => true,
  );
  const { path, state, kind } = usePlace();
  // A new screen size starts from its own default. Over the page, picking a place closes the menu.
  useEffect(() => {
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(MENU_KEY);
    } catch {
      // Private windows may refuse storage; the menu then starts full.
    }
    setMenu(!wide || kept === "small" ? "small" : "full");
  }, [wide, path, state, kind]);
  const over = full && !wide;
  useEffect(() => {
    if (!over) return;
    const close = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu("small");
      document.querySelector<HTMLElement>("[data-opens-menu]:not([hidden])")?.focus();
    };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [over]);
  const toggle = () => {
    const to = full ? "small" : "full";
    setMenu(to);
    if (!wide) return;
    try {
      localStorage.setItem(MENU_KEY, to);
    } catch {
      // As above: the choice lasts until the page closes.
    }
  };
  return { full, over, toggle };
}

export function Shell({
  name,
  isDemo,
  toCheck,
  plan,
  children,
}: {
  name: string;
  isDemo: boolean;
  toCheck: number;
  plan: PlanNow;
  children: React.ReactNode;
}) {
  const { full, over, toggle } = useMenu();
  const foldRef = useRef<HTMLButtonElement>(null);
  const label = full ? "Make the menu smaller" : "Open the menu";
  return (
    <>
      {isDemo && <DemoBar />}
      <div className="shell">
        <aside className="side" id="menu" aria-label="Menu">
          <div className="brand">
            <Logo href="/home" />
            <button
              ref={foldRef}
              type="button"
              className="fold"
              data-opens-menu
              aria-expanded={full}
              aria-controls="menu"
              aria-label={label}
              title={label}
              onClick={toggle}
            >
              {full ? <PanelLeftClose size={19} aria-hidden /> : <PanelLeftOpen size={19} aria-hidden />}
            </button>
          </div>
          <nav aria-label="Main">
            {GROUPS.map((g, i) => (
              <div key={i} className="group" role={g.title ? "group" : undefined} aria-label={g.title}>
                {g.title && (
                  <p className="title" aria-hidden>
                    <span>{g.title}</span>
                  </p>
                )}
                <Links places={g.places} toCheck={toCheck} />
              </div>
            ))}
          </nav>
          <div className="foot">
            {plan.selling && <PassLeft plan={plan} />}
            <Links places={[{ href: "/account", text: "Account", Icon: UserRound }]} />
            <GetApp>
              <Download size={20} aria-hidden />
              <span className="words">Get the app</span>
            </GetApp>
            <form action={signOut}>
              <button type="submit" title={isDemo ? "Leave demo" : "Sign out"}>
                <LogOut size={20} aria-hidden />
                <span className="words">{isDemo ? "Leave demo" : "Sign out"}</span>
              </button>
            </form>
            <div className="who">
              <span className="avatar" aria-hidden>
                {name.trim().charAt(0).toUpperCase() || "R"}
              </span>
              <span className="words">
                <b>{name.split(" ")[0]}</b>
                <span className="mut">Private to you</span>
              </span>
              <ThemeButton />
            </div>
          </div>
        </aside>
        <div className="veil" aria-hidden onClick={toggle} />
        <header className="top">
          <Logo href="/home" />
          <span style={{ display: "flex", gap: 8 }}>
            <GetApp className="btn getbtn">
              <Download size={17} aria-hidden /> Get app
            </GetApp>
            <ThemeButton />
            <Link href="/account" className="btn icon" aria-label="Account">
              <UserRound size={19} aria-hidden />
            </Link>
          </span>
        </header>
        <main className="main" id="main" inert={over}>
          <div className="inner">{children}</div>
        </main>
        <nav className="tabs" aria-label="Main, phone">
          <Links places={TABS} toCheck={toCheck} />
          <button
            type="button"
            aria-expanded={over}
            aria-controls="menu"
            onClick={() => {
              toggle();
              foldRef.current?.focus();
            }}
          >
            <Menu size={20} aria-hidden />
            <span className="words">More</span>
          </button>
        </nav>
      </div>
    </>
  );
}

/** The frame of every page while the server is still finding out who is here. Its links already work. */
export function ShellSoon() {
  return (
    <div className="shell">
      <aside className="side" aria-label="Menu">
        <div className="brand">
          <Logo href="/home" />
        </div>
        <nav aria-label="Main">
          {GROUPS.map((g, i) => (
            <div key={i} className="group">
              {g.title && (
                <p className="title" aria-hidden>
                  <span>{g.title}</span>
                </p>
              )}
              <Links places={g.places} />
            </div>
          ))}
        </nav>
      </aside>
      <header className="top">
        <Logo href="/home" />
      </header>
      <main className="main">
        <div className="inner">
          <div className="stack wide" role="status" aria-label="Loading">
            <p className="waking">Recall is waking up. This can take up to a minute after a quiet spell.</p>
            <div className="sk" />
            <div className="two">
              <div className="sk" style={{ minHeight: 320 }} />
              <div className="sk" style={{ minHeight: 320 }} />
            </div>
          </div>
        </div>
      </main>
      <nav className="tabs" aria-label="Main, phone">
        <Links places={TABS} />
        <button type="button" disabled>
          <Menu size={20} aria-hidden />
          <span className="words">More</span>
        </button>
      </nav>
    </div>
  );
}

/** How much live help is left, always in sight because it is what the pass is for. */
function PassLeft({ plan: { pass } }: { plan: PlanNow }) {
  const here = usePathname() === "/plan";
  const part = pass ? (pass.liveSecondsLeft / pass.liveSeconds) * 100 : 0;
  return (
    <Link href="/plan" className="passleft" title="My pass" aria-current={here ? "page" : undefined}>
      <Ticket size={20} aria-hidden />
      <span className="words">
        {pass ? (
          <>
            <b>{sayTime(pass.liveSecondsLeft)}</b> live help
            <i className="meter" aria-hidden>
              <i style={{ width: `${part}%` }} />
            </i>
          </>
        ) : (
          <>
            <b>Get a pass</b>
            <span className="mut small"> for live calls</span>
          </>
        )}
      </span>
    </Link>
  );
}

function DemoBar() {
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  return (
    <div className="demo" role="region" aria-label="Demo">
      <span>
        This is a demo<span className="long"> with a made-up person. Nothing here is real</span>.
      </span>
      <span style={{ display: "flex", gap: 18 }}>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (
              await confirm({
                title: "Start the demo again?",
                body: "Everything you changed in this demo goes back to how it was.",
                yes: "Start again",
              })
            )
              run(resetDemo, () => toast("The demo is back to the start"));
          }}
        >
          {busy ? <Spinner /> : <RotateCcw size={15} aria-hidden style={{ verticalAlign: "-2px", marginRight: 6 }} />}
          Start again
        </button>
        <form action={signOut}>
          <button type="submit">Leave demo</button>
        </form>
      </span>
    </div>
  );
}
