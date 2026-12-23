"use client";

import { BookOpen, House, LockKeyhole, Mic, NotebookText, RotateCcw, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { resetDemo, signOut } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { Spinner, ThemeButton, useJob } from "./ui";

const PLACES = [
  { href: "/home", text: "Home", Icon: House },
  { href: "/practice", text: "Practice", Icon: Mic },
  { href: "/cues", text: "Cues", Icon: NotebookText },
  { href: "/memory", text: "My memory", Icon: BookOpen },
  { href: "/account", text: "Account", Icon: UserRound },
];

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

function Links({ places }: { places: typeof PLACES }) {
  const path = usePathname();
  return places.map(({ href, text, Icon }) => (
    <Link
      key={href}
      href={href}
      title={text}
      aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}
    >
      <Icon size={20} aria-hidden />
      <span>{text}</span>
    </Link>
  ));
}

export function Shell({ name, isDemo, children }: { name: string; isDemo: boolean; children: React.ReactNode }) {
  return (
    <>
      {isDemo && <DemoBar />}
      <div className="shell">
        <aside className="side">
          <Logo href="/home" />
          <nav aria-label="Main">
            <Links places={PLACES} />
          </nav>
          <div className="foot">
            <p className="words mut small private">
              <LockKeyhole size={16} className="ok" style={{ flex: "none", marginTop: 3 }} aria-hidden />
              Private to you. Delete it any time.
            </p>
            <div className="row">
              <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="avatar" aria-hidden>
                  {name.trim().charAt(0).toUpperCase() || "R"}
                </span>
                <span className="words wrap">{name.split(" ")[0]}</span>
              </span>
              <ThemeButton />
            </div>
          </div>
        </aside>
        <header className="top">
          <Logo href="/home" />
          <span style={{ display: "flex", gap: 8 }}>
            <ThemeButton />
            <Link href="/account" className="btn icon" aria-label="Account">
              <UserRound size={19} aria-hidden />
            </Link>
          </span>
        </header>
        <main className="main" id="main">
          <div className="inner">{children}</div>
        </main>
        <nav className="tabs" aria-label="Main, phone">
          <Links places={PLACES.slice(0, 4)} />
        </nav>
      </div>
    </>
  );
}

function DemoBar() {
  const { busy, run } = useJob();
  const { toast, confirm } = useFeedback();
  return (
    <div className="demo" role="region" aria-label="Demo">
      <span>This is a demo with a made-up person. Nothing here is real.</span>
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
