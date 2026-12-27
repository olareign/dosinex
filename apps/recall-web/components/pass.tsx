"use client";

import {
  SHARE_DAYS,
  SHARE_PLACES,
  type PassPayment,
  type Plan,
  passDays,
  passName,
  passTier,
  saySpace,
  type SettleState,
} from "@dosinex/recall";
import { Check, Info, Ticket } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { buyPass, settlePass } from "@/lib/actions";
import { type Currency, say } from "@/lib/money";
import { tracker } from "@/lib/track";
import { Spinner, useJob } from "./ui";
import "./tiers.css";
import "./payment.css";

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

/** Prices show in dollars or naira. Paystack always charges the naira price, so that is on the button either way. */
export function BuyPass({
  passes,
  has,
  first,
  currency,
  sharing,
}: {
  passes: Plan["passes"];
  has: boolean;
  first?: number;
  currency: Currency;
  /** Hours can be shared at the moment. */
  sharing: boolean;
}) {
  const [shown, setShown] = useState(currency);
  const dollars = shown === "usd";
  const { busy, run } = useJob();
  const [days, setDays] = useState((passes.find((p) => p.days === first) ?? passes[1] ?? passes[0]!).days);
  const [problem, setProblem] = useState("");
  // One key for one choice, so pressing twice opens one checkout.
  const key = useRef("");
  const price = passes.find((p) => p.days === days)!;
  return (
    <form
      className="stack"
      aria-label="Buy a pass"
      onSubmit={(e) => {
        e.preventDefault();
        key.current ||= crypto.randomUUID();
        setProblem("");
        run(
          () => buyPass(key.current, days),
          ({ url }) => window.location.assign(url),
          (r) => {
            // That checkout cannot be used again; the next press opens a new one.
            if (r.code !== "OFFLINE") key.current = "";
            setProblem(r.message);
          },
        );
      }}
    >
      {problem && <Refused message={problem} pass={false} />}
      <div className="seg money" role="group" aria-label="Show prices in">
        {(["usd", "ngn"] as const).map((c) => (
          <button key={c} type="button" aria-pressed={c === shown} onClick={() => setShown(c)}>
            {c === "usd" ? "Dollars" : "Naira"}
          </button>
        ))}
      </div>
      <fieldset className="passes" data-n={passes.length}>
        <legend className="sr">How long</legend>
        {passes.map((p) => {
          return (
            <label key={p.days}>
              <input
                type="radio"
                name="days"
                className="sr"
                value={p.days}
                checked={p.days === days}
                onChange={() => {
                  key.current = "";
                  setDays(p.days);
                }}
              />
              <span className="tier" data-tier={passTier(p.days)?.toLowerCase()}>
                <b>{passTier(p.days) ?? "Pass"}</b>
                <span>{passDays(p.days)}</span>
                <Check className="tick" size={18} aria-hidden />
              </span>
              <span className="price">{say(shown, dollars ? p.usdCents : p.ngnKobo)}</span>
              {dollars && <span className="also">{say("ngn", p.ngnKobo)}</span>}
              <span className="gives">
                <b>{p.liveHours} hours</b> of live help
              </span>
              <span className="gives">
                {p.practices} {p.practices === 1 ? "practice" : "practices"}
              </span>
              <span className="gives">Videos up to {p.videoMinutes} min</span>
              <span className="gives">{p.videoDownloads} video downloads</span>
              <span className="gives">{saySpace(p.videoSpaceMb)} online space</span>
              {sharing && p.days === SHARE_DAYS && (
                <span className="gives">Share your hours with up to {SHARE_PLACES} people</span>
              )}
            </label>
          );
        })}
      </fieldset>
      <button className="btn primary pay" type="submit" disabled={busy}>
        {busy ? <Spinner /> : <Ticket size={18} aria-hidden />}
        {busy
          ? "Opening Paystack"
          : `Pay ${say("ngn", price.ngnKobo)}${dollars ? ` (about ${say("usd", price.usdCents)})` : ""}`}
      </button>
      <p className="mut small">
        {dollars
          ? `Paystack charges ${say("ngn", price.ngnKobo)}, and your bank turns that into your own money at its own rate. The dollar price is a guide. `
          : "You pay in naira on Paystack’s page. "}
        Nothing renews by itself. Hours you have not used are gone when the pass ends.
        {has && " Time left on a pass you bought is added to this one."}
      </p>
    </form>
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
  if (now?.state === "paid")
    return (
      <div className="note okn refused" role="status">
        <span>Payment received. Your {passName(now.days)} has started.</span>
        <div className="btns">
          <Link className="btn" href={`/plan/payments/${reference}`}>
            See receipt
          </Link>
          <Link className="btn" href="/live">
            Start a live call
          </Link>
        </div>
      </div>
    );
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
