"use client";

import {
  BookOpen,
  Copy,
  Download,
  FileText,
  Footprints,
  House,
  LogOut,
  type LucideIcon,
  Menu,
  Mic,
  NotebookText,
  Radio,
  ReceiptText,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Star,
  Ticket,
  UserRound,
  Video,
} from "lucide-react";
import type { PlanNow } from "@dosinex/recall";
import { PlanCoin } from "./plan-coin";
import { Pic } from "./site/pic";
import { Skeleton } from "./skeleton";
import { metal } from "./tier-tag";
import { showAround, Tour } from "./tour";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { resetDemo, signOut } from "@/lib/actions";
import { isHere, MENU_KEY, WIDE } from "@/lib/menu";
import type { TimeLeft } from "@/lib/pass-time";
import { useFeedback } from "./feedback";
import "./shell.css";
import { Hours } from "./hours";
import { GetApp } from "./install";
import { Spinner, ThemeButton, useJob } from "./ui";

/** `tour` names the places the walkthrough stops at. */
type Place = { href: string; text: string; Icon: LucideIcon; tour?: string };
const GROUPS: { title?: string; places: Place[] }[] = [
  { places: [{ href: "/home", text: "Home", Icon: House }] },
  {
    title: "Your calls",
    places: [
      { href: "/live", text: "Live calls", Icon: Radio, tour: "live" },
      { href: "/practice", text: "Practice", Icon: Mic, tour: "practice" },
      { href: "/cues", text: "Cues", Icon: NotebookText },
      { href: "/record", text: "Record a video", Icon: Video },
    ],
  },
  {
    title: "Your work",
    places: [
      { href: "/memory", text: "My memory", Icon: BookOpen, tour: "memory" },
      { href: "/memory?state=kept&kind=story", text: "My stories", Icon: Star },
      { href: "/memory/add", text: "Add history", Icon: Copy, tour: "add" },
      { href: "/memory/cv", text: "CVs", Icon: FileText },
    ],
  },
];
/** On a phone. Live is raised in the middle, because it is what Recall is for. The rest is under More. */
const TABS: Place[] = [
  { href: "/home", text: "Home", Icon: House },
  { href: "/practice", text: "Practice", Icon: Mic, tour: "practice" },
  { href: "/live", text: "Live", Icon: Radio, tour: "live" },
  { href: "/memory", text: "Memory", Icon: BookOpen, tour: "memory" },
];

const MY_PASS: Place[] = [{ href: "/plan", text: "My pass", Icon: Ticket }];
const ACCOUNT: Place[] = [
  { href: "/plan/payments", text: "Payments", Icon: ReceiptText },
  { href: "/account", text: "Account", Icon: UserRound },
];
/** Pages that are not in the menu by themselves. */
const ELSEWHERE: Place[] = [...MY_PASS, ...ACCOUNT, { href: "/apps", text: "Get the app", Icon: Download }];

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
  return places.map(({ href, text, Icon, tour }) => (
    // The main places are fetched ahead, so changing between them is instant.
    <Link
      key={href}
      href={href}
      prefetch={AHEAD.has(href) || undefined}
      title={text}
      data-tour={tour}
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

/** Where the page belongs, for the top bar. */
function Here() {
  const place = usePlace();
  const all = [...GROUPS.flatMap((g) => g.places), ...ELSEWHERE];
  // The longest address wins, so "Add history" is not taken for "My memory".
  const here = all.filter((p) => isHere(p.href, place)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <span className="here" aria-hidden>
      {here?.text}
    </span>
  );
}

/** The pass someone has, struck in metal. Everyone sees at a glance which one it is and how long it still runs. */
function PlanTag({ plan, left }: { plan: PlanNow; left: TimeLeft }) {
  const tier = plan.pass?.tier;
  if (!tier) return null;
  return (
    <Link href="/plan" className="plantag" data-tour="pass" aria-label={`${tier} pass, ${left.text}. Open My pass`}>
      <PlanCoin tier={tier} left={left.part} size={34} />
      <b>{tier}</b>
      <small>{left.text}</small>
    </Link>
  );
}
const canBuy = (plan: PlanNow) => plan.selling && plan.access === "free" && !plan.pass;

/** At the foot of the menu: the pass itself, or the way to one. */
function PassCard({ plan, left }: { plan: PlanNow; left: TimeLeft | null }) {
  const tier = plan.pass?.tier;
  if (tier && left)
    return (
      <Link href="/plan" className="passcard metal" data-tier={metal(tier)} data-tour="pass">
        <Pic className="rose" src={`/site/rose-${metal(tier)}.svg`} alt="" />
        <b>{tier} pass</b>
        <span>{left.text}</span>
      </Link>
    );
  if (!canBuy(plan)) return null;
  return (
    <Link href="/plan" className="passcard" data-tour="pass">
      <b>Get live help</b>
      <span className="mut">Reminders from your stories during real calls.</span>
      <span className="btn primary">See passes</span>
    </Link>
  );
}

/** Behind the person's initial: their account, the app, the walkthrough and the way out. */
function MyMenu({ name, isDemo, tier, welcome }: { name: string; isDemo: boolean; tier?: string; welcome: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  const close = () => list.current?.hidePopover();
  return (
    <>
      <button
        type="button"
        className="avatar"
        popoverTarget="my-menu"
        aria-label={tier ? `Your account, ${tier} pass` : "Your account"}
      >
        {name.trim().charAt(0).toUpperCase() || "R"}
      </button>
      <div
        ref={list}
        id="my-menu"
        className="mymenu"
        popover="auto"
        onBeforeToggle={(e) => {
          const button = document.querySelector('[popovertarget="my-menu"]')?.getBoundingClientRect();
          if (e.newState === "open" && button) e.currentTarget.style.top = `${button.bottom + 10}px`;
        }}
      >
        <p className="wrap">{name}</p>
        <Link href="/account" onClick={close}>
          <UserRound size={20} aria-hidden /> Account
        </Link>
        <Link href="/plan" onClick={close}>
          <Ticket size={20} aria-hidden /> My pass
        </Link>
        {/* Closes when anything in it is pressed, whichever kind of device it is. */}
        <span onClickCapture={close}>
          <GetApp>
            <Download size={20} aria-hidden /> Get the app
          </GetApp>
        </span>
        {welcome && (
          <button
            type="button"
            onClick={() => {
              close();
              showAround();
            }}
          >
            <Footprints size={20} aria-hidden /> Show me around
          </button>
        )}
        <form action={signOut}>
          <button type="submit">
            <LogOut size={20} aria-hidden /> {isDemo ? "Leave demo" : "Sign out"}
          </button>
        </form>
      </div>
    </>
  );
}

export function Shell({
  name,
  isDemo,
  toCheck,
  plan,
  left,
  welcome,
  children,
}: {
  name: string;
  isDemo: boolean;
  toCheck: number;
  plan: PlanNow;
  /** Null without a pass of one's own. */
  left: TimeLeft | null;
  /** The walkthrough is switched on. */
  welcome: boolean;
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
            <Links places={[...MY_PASS, ...ACCOUNT]} />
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
            <PassCard plan={plan} left={left} />
          </div>
        </aside>
        <div className="veil" aria-hidden onClick={toggle} />
        <div className="col">
          <header className="topbar">
            <Logo href="/home" />
            <Here />
            <Hours plan={plan} />
            {left && <PlanTag plan={plan} left={left} />}
            {canBuy(plan) && (
              <Link href="/plan" className="btn primary" data-tour="pass">
                <Ticket size={18} aria-hidden /> Get a pass
              </Link>
            )}
            <ThemeButton />
            <MyMenu name={name} isDemo={isDemo} tier={plan.pass?.tier ?? undefined} welcome={welcome} />
          </header>
          <main className="main" id="main" inert={over}>
            <div className="inner">{children}</div>
          </main>
        </div>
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
      {welcome && <Tour name={name.split(" ")[0]!} />}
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
      <div className="col">
        <header className="topbar">
          <Logo href="/home" />
          <Here />
        </header>
        <main className="main">
          <div className="inner">
            <p className="waking" role="status">
              Recall is waking up. This can take up to a minute after a quiet spell.
            </p>
            <Skeleton kind="home" />
          </div>
        </main>
      </div>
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
