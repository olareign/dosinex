import { Info } from "lucide-react";
import type { OpenDoor } from "@dosinex/recall";
import Image from "next/image";
import { type ReactNode, Suspense } from "react";
import { api } from "@/lib/api";
import { env } from "@/lib/env";
import { DemoButton } from "./demo-button";
import { Logo } from "./shell";
import { ThemeButton } from "./ui";

const Demo = () => (
  <section className="stack tight explore" aria-labelledby="explore">
    <h2 id="explore">Explore Recall</h2>
    <p className="mut">Look around as a made-up engineer called Tobi. No sign-up.</p>
    <DemoButton />
  </section>
);
/**
 * Marks the page when the API says the demo is off, which hides it (globals.css). The button itself is never swapped for
 * another one: a tap in that moment was lost. While the API wakes up or is away it stays, and says so if it fails.
 */
async function DemoShut() {
  const open = await api<OpenDoor>("/v1/open").catch(() => null);
  return open && !open.demo ? <i className="nodemo" hidden /> : null;
}

/** The page around signing in and signing up. */
export function Door({ title, lead, children }: { title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <main className="door">
      <div className="in">
        <div className="row">
          <Logo href="/" />
          <ThemeButton />
        </div>
        <div className="mid">
          <div className="stack tight">
            <h1>{title}</h1>
            <p className="mut" style={{ fontSize: 17 }}>
              {lead}
            </p>
          </div>
          {children}
          {env().DEMO_ENABLED && (
            <>
              <Demo />
              <Suspense fallback={null}>
                <DemoShut />
              </Suspense>
            </>
          )}
        </div>
        <p className="mut small">Private test. What you add is private to you, and you can delete it any time.</p>
      </div>
      <div className="pic">
        <Image
          src="/people/practice.jpg"
          alt="A woman smiling at her laptop while she practises"
          fill
          sizes="50vw"
          priority
        />
        <div className="over">
          <p className="small" style={{ color: "#5c5e78" }}>
            Question 2 of 5
          </p>
          <p style={{ fontSize: 19, fontWeight: 500 }}>Tell me about a time something broke and you had to fix it.</p>
        </div>
      </div>
    </main>
  );
}

export const Notice = ({ good, children }: { good?: boolean; children: ReactNode }) => (
  <p className={`note ${good ? "okn" : "warnn"}`} role="status">
    <Info size={18} aria-hidden />
    {children}
  </p>
);
