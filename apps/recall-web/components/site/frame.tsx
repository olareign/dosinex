import { saySpace, type VideoPlan } from "@dosinex/recall";
import type { Pass } from "@dosinex/recall/admin";
import Image from "next/image";
import Link from "next/link";
import { PrivacyChoice } from "@/components/consent";
import { InviteHere } from "@/components/install";
import { ThemeButton } from "@/components/ui";
import { say } from "@/lib/money";
import { Contours, Rings, Slopes } from "./art";
import { Motion } from "./motion";
import { Passes } from "./passes";
import { Ico, Mark, Pic } from "./pic";
import "./site.css";

type Passes_ = Pass[];

/** What both public pages share: the menu over the violet top, the last call and the footer. */
/** Small numbers read better as words. */
const words = (n: number) =>
  ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);

export function Frame({
  top,
  here,
  dosinex,
  passes,
  free,
  invite,
  desktop,
  children,
}: {
  top: React.ReactNode;
  here: "/" | "/pricing" | "/get";
  dosinex: string;
  passes: Passes_;
  /** Practices everyone gets without a pass. */
  free: number;
  /** The admin's switch for the invitation to get the app, and whether there is one for computers. */
  invite: boolean;
  desktop: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="lp">
      <InviteHere on={invite} desktop={desktop} />
      <div className="hero">
        <div className="arcs" aria-hidden="true" />
        <div className="w">
          <nav className="top" aria-label="Main">
            <Link className="lg" href="/" aria-label="Dosinex Recall, home">
              <Mark />
            </Link>
            <div className="ls">
              <Link href="/" aria-current={here === "/" ? "page" : undefined}>
                Home
              </Link>
              <Link href="/#features">Features</Link>
              <Link href="/#how">How it works</Link>
              <Link href="/pricing" aria-current={here === "/pricing" ? "page" : undefined}>
                Pricing
              </Link>
              <Link href="/get" aria-current={here === "/get" ? "page" : undefined}>
                Download
              </Link>
            </div>
            <ThemeButton className="b sq" />
            <Link className="b si" href="/sign-in">
              Sign in
            </Link>
            <Link className="b p" href="/sign-up">
              Start free
            </Link>
          </nav>
        </div>
        {top}
      </div>
      <main>
        {children}
        <div className="end">
          <div className="w">
            <section className="cta">
              <Rings />
              <div>
                <h2>Your next interview could be your best one</h2>
                <p>
                  Add your history today
                  {free
                    ? ` and try your first ${free === 1 ? "practice" : `${words(free)} practices`} free`
                    : " for free"}
                  .
                </p>
                <Link className="b" href="/sign-up">
                  Start free
                </Link>
              </div>
              <div className="im">
                <Image
                  src="/site/hero.jpg"
                  alt="A smiling woman in a yellow blazer"
                  width={1100}
                  height={1381}
                  sizes="(max-width: 980px) 100vw, 50vw"
                />
              </div>
            </section>
          </div>
        </div>
      </main>
      <Foot dosinex={dosinex} from={passes[0]!.usdCents} free={free} />
      <Motion />
    </div>
  );
}

const Foot = ({ dosinex, from, free }: { dosinex: string; from: number; free: number }) => (
  <footer>
    <Slopes />
    <div className="w">
      <ul className="md" aria-label="How Recall is paid for">
        <li>
          <Ico name="mic-48" />
          <b>Free to start</b>Your memory
          {free ? ` and ${words(free)} ${free === 1 ? "practice" : "practices"}` : " and the sample call"}
        </li>
        <li>
          <Ico name="coin-multiple-48" />
          <b>Passes from {say("usd", from)}</b>Pay once, for the days you need
        </li>
        <li>
          <Ico name="calendar-48" />
          <b>No renewals</b>A pass ends by itself
        </li>
        <li>
          <Ico name="shield-checkmark-48" />
          <b>Paid through Paystack</b>You pay in naira
        </li>
      </ul>
      <div className="fg">
        <div>
          <Pic src="/brand/recall-dark.svg" alt="Dosinex Recall" />
          <p>Remember your best work, practise saying it, and keep a few cue words beside your call.</p>
        </div>
        <nav aria-label="Recall">
          <b>Recall</b>
          <Link href="/#features">Features</Link>
          <Link href="/#how">How it works</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/sign-in#explore">Try the demo</Link>
        </nav>
        <nav aria-label="Dosinex">
          <b>Dosinex</b>
          <a href={dosinex}>Make your page</a>
          <a href={`${dosinex}/featured`}>Featured people</a>
          <a href={`${dosinex}/hiring`}>Hire from real work</a>
        </nav>
        <nav aria-label="Help and account">
          <b>Help and account</b>
          <Link href="/#faq">Good to know</Link>
          <Link href="/sign-in">Sign in</Link>
          <Link href="/get">Get the app</Link>
        </nav>
      </div>
      <div className="br">
        <span>© {new Date().getFullYear()} Dosinex. All rights reserved.</span>
        <span>
          <a href={`${dosinex}/terms`}>Terms of service</a>
          <a href={`${dosinex}/privacy`}>Privacy policy</a>
          <PrivacyChoice />
        </span>
      </div>
    </div>
    <div className="wm" aria-hidden="true">
      <Pic src="/brand/recall-dark.svg" alt="" />
    </div>
  </footer>
);

export const Facts = ({ free }: { free: number }) => (
  <div className="w facts">
    <div>
      <Ico name="mic-48" size="big" />
      <strong>{free || "Free"}</strong>
      <span className="m">
        {free ? `free ${free === 1 ? "practice" : "practices"} to start` : "to add your history"}
      </span>
    </div>
    <div>
      <Ico name="calendar-48" size="big" />
      <strong>1 day</strong>
      <span className="m">is the shortest pass</span>
    </div>
    <div>
      <Ico name="arrow-clockwise-dashes-32" size="big" />
      <strong>0</strong>
      <span className="m">automatic renewals</span>
    </div>
    <div>
      <Ico name="person-key-32" size="big" />
      <strong>1</strong>
      <span className="m">account for Dosinex and Recall</span>
    </div>
  </div>
);

export const Prices = ({
  passes,
  selling,
  sharing,
  title,
  free,
  video,
}: {
  passes: Passes_;
  selling: boolean;
  sharing: boolean;
  title?: boolean;
  free: number;
  video: VideoPlan;
}) => (
  <section className="sec say" id="prices">
    <Contours />
    <div className="w">
      {title && (
        <div className="sh near">
          <h2>Pay only while you’re interviewing</h2>
          <p className="m">Buy a pass for the time you need. Nothing renews by itself.</p>
        </div>
      )}
      <Passes passes={passes} selling={selling} sharing={sharing} />
      <div className="fr">
        <Ico name="premium-32" size="big" />
        <div>
          <b>Try it free first</b>
          <br />
          <span className="m">
            Your memory, {free} {free === 1 ? "practice" : "practices"} and cue words for 3 stories. Videos up to{" "}
            {video.videoMinutes} minutes, {video.videoDownloads} {video.videoDownloads === 1 ? "download" : "downloads"}{" "}
            and {saySpace(video.videoSpaceMb)} online. No card needed.
          </span>
        </div>
        <Link className="b" href="/sign-up">
          Start free
        </Link>
      </div>
      <p className="m nt">You pay in naira on Paystack’s page. The dollar price is a guide.</p>
    </div>
  </section>
);

export const GoodToKnow = ({ items }: { items: readonly (readonly [string, string])[] }) => (
  <section className="sec" id="faq">
    <div className="w fqw">
      <div>
        <h2>Good to know</h2>
      </div>
      <div>
        {items.map(([q, a], i) => (
          <details key={q} open={i === 0}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </div>
  </section>
);
