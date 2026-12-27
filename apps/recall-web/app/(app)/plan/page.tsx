import { passesOnSale } from "@dosinex/recall/admin";
import { type Connections, type PaymentStatus, passName, type Plan, returnedPass, sayTime } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GetHistory } from "@/components/ai-apps";
import { BuyPass, Settle } from "@/components/pass";
import { Day } from "@/components/ui";
import { say } from "@/lib/money";
import { currentPerson, load } from "@/lib/session";

export const metadata: Metadata = { title: "My pass" };
const PAID: Record<PaymentStatus, [label: string, tone: string]> = {
  paid: ["Paid", "okc"],
  pending: ["Not confirmed", "warnc"],
  review: ["Being checked", "warnc"],
  failed: ["Not completed", "plain"],
};
const WITHOUT = {
  tester: ["You have full access", "You were invited to test Recall, so nothing here is counted."],
  open: ["Recall is open for now", "Passes are not on sale yet, so you can use everything without one."],
  free: ["You are on the free plan", ""],
  pass: ["", ""],
} as const;

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[]; days?: string | string[] }>;
}) {
  const { reference, days } = await searchParams;
  // The buttons on the pricing page lead here, for people who have no account yet as well.
  const me = await currentPerson();
  if (!me) redirect("/sign-up");
  const plan = await load<Plan>("/v1/plan");
  const { pass, access } = plan;
  const back = returnedPass(reference);
  const free = plan.freePracticesLeft;
  // A new pass is a good moment to bring the history up to date, for people who have an app that can.
  const apps = back && pass ? await load<Connections>("/v1/connections") : null;
  return (
    <>
      <div className="head">
        <h1>My pass</h1>
        <p className="mut">A pass gives you live help on your calls and more practice. It ends by itself.</p>
      </div>
      <div className="stack wide">
        {back && <Settle key={back} reference={back} payment={plan.payments.find((p) => p.reference === back)} />}
        {apps?.open && apps.connections.length > 0 && (
          <section className="card stack" aria-labelledby="fresh">
            <h2 id="fresh">Bring your history up to date</h2>
            <p className="mut">New work since last time? Your AI app can send it before your next interview.</p>
            <GetHistory connections={apps.connections} isDemo={me.isDemo} />
          </section>
        )}
        {pass ? (
          <section className="passnow" aria-label="Your pass">
            <div>
              <p>Live help left</p>
              <p className="big">{sayTime(pass.liveSecondsLeft)}</p>
              <span className="meter" aria-hidden>
                <i style={{ width: `${(pass.liveSecondsLeft / pass.liveSeconds) * 100}%` }} />
              </span>
              <p>
                {sayTime(pass.liveSeconds - pass.liveSecondsLeft)} used of {sayTime(pass.liveSeconds)}
              </p>
            </div>
            <dl>
              <div>
                <dt>Practices left</dt>
                <dd>
                  {pass.practicesLeft} of {pass.practices}
                </dd>
              </div>
              <div>
                <dt>Ends</dt>
                <dd>
                  <Day at={pass.endsAt} />
                </dd>
              </div>
            </dl>
            <Link className="btn" href="/live">
              Start a live call
            </Link>
          </section>
        ) : (
          <section className="card stack tight" aria-label="Your plan">
            <h2>{WITHOUT[access][0]}</h2>
            <p className="mut">
              {access === "free"
                ? `${free ? `${free} free ${free === 1 ? "practice" : "practices"} left` : "Your free practices are used"}. The sample call is free too. Real calls need a pass.`
                : WITHOUT[access][1]}
            </p>
          </section>
        )}
        {plan.selling && (
          <section className="card stack" aria-labelledby="buy">
            <h2 id="buy">{pass ? "Add more time" : "Choose a pass"}</h2>
            <BuyPass passes={passesOnSale(plan.passes)} has={pass !== null} first={Number(days) || undefined} />
          </section>
        )}
        {plan.payments.length > 0 && (
          <section className="card stack" aria-labelledby="paid">
            <h2 id="paid">Your payments</h2>
            <ul className="rows">
              {plan.payments.map((p) => (
                <li key={p.reference} className="row">
                  <div>
                    <h3>{passName(p.days)}</h3>
                    <p className="mut small">
                      <Day at={p.createdAt} />, {say("ngn", p.amountKobo)}
                    </p>
                  </div>
                  <span className={`chip ${PAID[p.status][1]}`}>{PAID[p.status][0]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
