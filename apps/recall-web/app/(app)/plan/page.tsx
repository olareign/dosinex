import { passesOnSale } from "@dosinex/recall/admin";
import { type Connections, type OnlineVideos, type Plan, returnedPass, type SharedHours } from "@dosinex/recall";
import { CircleCheck, Gift } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GetHistory } from "@/components/ai-apps";
import { MyPass } from "@/components/my-pass";
import { Settle, Tickets } from "@/components/pass";
import { PaymentRows } from "@/components/payment";
import { SharedPass, ShareOwner } from "@/components/share-hours";
import { VideoUse } from "@/components/video-plan";
import { homeCurrency } from "@/lib/money";
import { timeLeft } from "@/lib/pass-time";
import { currentPerson, load } from "@/lib/session";

export const metadata: Metadata = { title: "My pass" };
const WITHOUT = {
  tester: ["You have full access", "You were invited to test Recall, so nothing here is counted."],
  open: ["Recall is open for now", "Passes are not on sale yet, so you can use everything without one."],
  free: ["You are on the free plan", ""],
  pass: ["", ""],
} as const;

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string | string[]; days?: string | string[]; joined?: string | string[] }>;
}) {
  const { reference, days, joined } = await searchParams;
  // The buttons on the pricing page lead here, for people who have no account yet as well.
  const me = await currentPerson();
  if (!me) redirect("/sign-up");
  const [plan, shared, videos] = await Promise.all([
    load<Plan>("/v1/plan"),
    load<SharedHours>("/v1/hours"),
    load<OnlineVideos>("/v1/videos"),
  ]);
  const currency = homeCurrency((await headers()).get("x-vercel-ip-country"));
  const { pass, access } = plan;
  const back = returnedPass(reference);
  const free = plan.freePracticesLeft;
  // Hours from someone else have their own card. What is left over is a pass of one's own.
  const others = shared.from.reduce((n, f) => n + f.seconds, 0);
  const own = pass && (pass.practices > 0 || pass.liveSeconds > others) ? pass : null;
  const newest = shared.from.at(-1);
  // A new pass is a good moment to bring the history up to date, for people who have an app that can.
  const apps = back && pass ? await load<Connections>("/v1/connections") : null;
  return (
    <>
      <div className="head">
        <h1>{pass || !plan.selling ? "My pass" : "Get live help on your calls"}</h1>
        <p className="mut">
          {pass || !plan.selling
            ? "Live help on your calls, more practice and longer videos."
            : "With a pass, Recall listens to your real calls. When someone asks a question, it shows a few words from work you really did."}
        </p>
      </div>
      <div className="stack wide">
        {back && <Settle key={back} reference={back} payment={plan.payments.find((p) => p.reference === back)} />}
        {apps?.open && apps.connections.length > 0 && (
          <section className="card stack" aria-labelledby="fresh">
            <h2 id="fresh">Bring your history up to date</h2>
            <p className="mut">
              If you have done new work since last time, your AI app can send it before your next interview.
            </p>
            <GetHistory connections={apps.connections} isDemo={me.isDemo} />
          </section>
        )}
        {joined && newest && (
          <p className="note okn" role="status">
            <CircleCheck size={18} aria-hidden />
            <span>The hours {newest.by} shared are yours now.</span>
          </p>
        )}
        {own?.given && (
          <p className="note" role="note">
            <Gift size={18} aria-hidden />
            <span>This {own.tier} pass was given to you. There is nothing to pay.</span>
          </p>
        )}
        {own && (
          <MyPass
            pass={own}
            left={timeLeft(own)}
            owner={shared.owner}
            can={me.features.recorder ? videos.can : null}
            full
            selling={plan.selling}
          />
        )}
        {shared.from.map((f) => (
          <SharedPass key={f.id} from={f} selling={plan.selling} />
        ))}
        {plan.selling && (
          <Tickets
            title={pass ? "Add more time" : "Choose a pass"}
            passes={passesOnSale(plan.passes)}
            has={pass !== null}
            first={passesOnSale(plan.passes).find((p) => p.days === Number(days))?.days}
            currency={currency}
            sharing={plan.sharing ?? false}
            screenshotMinutes={plan.screenshotMinutes}
          />
        )}
        {shared.owner && own && <ShareOwner view={shared.owner} />}
        {!own && !newest && (
          <section className="card row" aria-label="Your plan">
            <div>
              <h2>{WITHOUT[access][0]}</h2>
              <p className="mut">
                {access === "free"
                  ? `${free ? `${free} free ${free === 1 ? "practice" : "practices"} left` : "Your free practices are used"}. The sample call is free too. Real calls need a pass.`
                  : WITHOUT[access][1]}
              </p>
            </div>
            <Link className="btn" href={access === "free" && !free ? "/live" : "/practice"}>
              {access === "free" ? (free ? "Practise free" : "Try the sample call") : "Practise"}
            </Link>
          </section>
        )}
        {!own && me.features.recorder && videos.can && <VideoUse can={videos.can} />}
        {plan.payments.length > 0 && (
          <section className="card stack" aria-labelledby="paid">
            <div className="row">
              <h2 id="paid">Your payments</h2>
              <Link href="/plan/payments">See all payments</Link>
            </div>
            <PaymentRows payments={plan.payments.slice(0, 3)} />
          </section>
        )}
      </div>
    </>
  );
}
