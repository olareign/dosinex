"use client";

import {
  SHARE_DAYS,
  SHARE_PLACES,
  sayExtraScreenshots,
  type PassPayment,
  type Plan,
  type PassDays,
  passDays,
  passName,
  passTier,
  saySpace,
  type SettleState,
} from "@dosinex/recall";
import { Check, Info } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { buyPass, settlePass } from "@/lib/actions";
import { type Currency, say } from "@/lib/money";
import { tracker } from "@/lib/track";
import { PlanCoin } from "./plan-coin";
import { Pic } from "./site/pic";
import { Spinner, useJob } from "./ui";
import "./tiers.css";
import "./payment.css";
import "./ticket.css";

/** Why something did not start. When a pass would solve it, the way to one is right there. */
export const Refused = ({ message, pass }: { message: string; pass: boolean }) => (
  <div className={`note ${pass ? "warnn" : "badn"} refused`} role="alert">
    <span>{message}</span>
    {pass && (
      <Link className="btn" href="/plan">
        See passes
      </Link>
    )}
  </div>
);

const PICK = 30;
/** What each pass is for, so nobody has to work it out from the number of days. */
const FOR: Record<number, string> = {
  1: "For one interview",
  7: "For a week of interviews",
  30: "For your whole job search",
};

/**
 * The passes as tickets, each with its own button to Paystack. Prices show in dollars or naira. Paystack always charges
 * the naira price, so that is on the ticket either way. `brief` is the shorter version on the home page.
 */
export function Tickets({
  title,
  about,
  passes,
  has,
  first,
  currency,
  sharing,
  screenshotMinutes = 0,
  brief,
}: {
  title: string;
  about?: string;
  passes: Plan["passes"];
  has: boolean;
  /** The one they chose on the public pages. */
  first?: number;
  currency: Currency;
  /** Hours can be shared at the moment. */
  sharing: boolean;
  /** Live time a screenshot takes past the free ones. How many are free is said once they have the pass. */
  screenshotMinutes?: number | undefined;
  brief?: boolean;
}) {
  const id = useId();
  const [shown, setShown] = useState(currency);
  const dollars = shown === "usd";
  const { busy, run } = useJob();
  const [paying, setPaying] = useState<PassDays | null>(null);
  const [problem, setProblem] = useState("");
  // One key for one pass, so pressing twice opens one checkout.
  const keys = useRef<Partial<Record<PassDays, string>>>({});
  const chosen = useRef<HTMLElement>(null);
  useEffect(() => chosen.current?.scrollIntoView({ block: "center" }), []);
  const buy = (days: PassDays) => {
    const key = (keys.current[days] ??= crypto.randomUUID());
    setProblem("");
    setPaying(days);
    run(
      () => buyPass(key, days),
      ({ url }) => window.location.assign(url),
      (r) => {
        // That checkout cannot be used again; the next press opens a new one.
        if (r.code !== "OFFLINE") delete keys.current[days];
        setPaying(null);
        setProblem(r.message);
      },
    );
  };
  return (
    <section className="tickets" aria-labelledby={id} data-brief={brief || undefined}>
      <div className="thead">
        <div>
          <h2 id={id}>{title}</h2>
          {about && <p className="mut">{about}</p>}
        </div>
        <div className="seg money" role="group" aria-label="Show prices in">
          {(["usd", "ngn"] as const).map((c) => (
            <button key={c} type="button" aria-pressed={c === shown} onClick={() => setShown(c)}>
              {c === "usd" ? "Dollars" : "Naira"}
            </button>
          ))}
        </div>
      </div>
      {problem && <Refused message={problem} pass={false} />}
      <div className="trow" data-n={passes.length}>
        {passes.map((p) => {
          const tier = passTier(p.days);
          const metal = tier?.toLowerCase();
          const lead = p.days === (first ?? PICK);
          const opening = paying === p.days;
          return (
            <article
              key={p.days}
              ref={p.days === first ? chosen : undefined}
              className="tkt"
              data-tier={metal}
              data-first={lead || undefined}
              aria-label={passName(p.days)}
            >
              <div className="tk-top">
                {metal && <Pic className="rose" src={`/site/rose-${metal}.svg`} alt="" />}
                <p>
                  <span>{tier ?? "Pass"}</span>
                  {p.days === PICK && <small>Our pick</small>}
                </p>
                <p>
                  <b>{p.days}</b> {p.days === 1 ? "day" : "days"}
                </p>
              </div>
              <div className="tk-in">
                <p className="for">{FOR[p.days]}</p>
                <p className="price">{say(shown, dollars ? p.usdCents : p.ngnKobo)}</p>
                {dollars && <p className="also">You pay {say("ngn", p.ngnKobo)}</p>}
                <ul>
                  {[
                    <>
                      <b>{p.liveHours} hours</b> of live help{!brief && " on real calls"}
                    </>,
                    `${p.practices} ${p.practices === 1 ? "practice" : "practices"}${brief ? "" : " with feedback"}`,
                    ...(brief
                      ? []
                      : [
                          `Videos up to ${p.videoMinutes} minutes`,
                          `${p.videoDownloads} video downloads`,
                          `${saySpace(p.videoSpaceMb)} online space`,
                        ]),
                    ...(!brief && sharing && p.days === SHARE_DAYS
                      ? [`Share your hours with up to ${SHARE_PLACES} people`]
                      : []),
                  ].map((line, i) => (
                    <li key={i}>
                      <Check size={18} aria-hidden />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={`btn ${lead ? "primary" : ""}`}
                  disabled={busy || paying !== null}
                  onClick={() => buy(p.days)}
                >
                  {opening && <Spinner />}
                  {opening ? "Opening Paystack" : `Get ${tier ?? passDays(p.days)}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!brief && (
        <p className="mut">
          {dollars
            ? "Paystack charges the naira price, and your bank turns it into your own money at its own rate. "
            : "You pay in naira on Paystack’s page. "}
          {screenshotMinutes > 0 && `${sayExtraScreenshots(screenshotMinutes)} `}
          Nothing renews by itself. Hours you have not used are gone when the pass ends.
          {has && " Time left on a pass you bought is added to the new one."}
        </p>
      )}
    </section>
  );
}

/** After Paystack sends the person back. It asks a few times, because a bank can take a moment. */
export function Settle({ reference, payment }: { reference: string; payment?: PassPayment }) {
  const router = useRouter();
  const [now, setNow] = useState<SettleState | null>(null);
  const [tries, setTries] = useState(0);
  const over = now && now.state !== "pending";
  const slow = !over && tries >= 6;
  useEffect(() => {
    if (over || slow) return;
    let gone = false;
    const t = setTimeout(
      async () => {
        const r = await settlePass(reference).catch(() => null);
        if (gone) return;
        if (r?.ok) setNow(r.data);
        else if (r && r.code !== "AWAY") return router.replace("/plan");
        setTries((n) => n + 1);
      },
      tries ? 3000 : 0,
    );
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [over, reference, router, slow, tries]);
  useEffect(() => {
    if (now?.state === "paid" && payment)
      tracker.purchase({ reference, amountKobo: payment.amountKobo, item: `pass_${payment.days}` });
  }, [now, payment, reference]);
  if (now?.state === "paid") {
    const tier = passTier(now.days);
    return (
      <section className="card started" role="status">
        {tier && <PlanCoin tier={tier} left={1} size={72} />}
        <h2>Payment received. Your {passName(now.days)} has started.</h2>
        <div className="btns">
          <Link className="btn" href={`/plan/payments/${reference}`}>
            See receipt
          </Link>
          <Link className="btn primary" href="/live">
            Start a live call
          </Link>
        </div>
      </section>
    );
  }
  if (now?.state === "failed")
    return (
      <p className="note warnn" role="status">
        <Info size={18} aria-hidden />
        That payment was not completed, so no pass was started. You can try again below. If you do pay on that page,
        your pass still starts by itself.
      </p>
    );
  if (now?.state === "review")
    return (
      <p className="note warnn" role="status">
        <Info size={18} aria-hidden />
        We received a payment that does not match the price. We are checking it. Your reference is {reference}.
      </p>
    );
  return (
    <p className="note" role="status">
      {slow ? <Info size={18} aria-hidden /> : <Spinner />}
      {slow
        ? "Your bank has not confirmed the payment yet. If you paid, your pass starts by itself. Come back to this page in a few minutes."
        : "Checking your payment with Paystack"}
    </p>
  );
}
