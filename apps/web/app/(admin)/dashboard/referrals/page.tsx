import { describeReward, formatNaira } from "@dosinex/shared";
import { redirect } from "next/navigation";
import { CopyLink } from "@/components/cms/CopyLink";
import { LocalTime } from "@/components/cms/LocalTime";
import { ReferralCodeForm } from "@/components/referrals/ReferralCodeForm";
import { getCmsContext } from "@/lib/cms-data";
import { env } from "@/lib/env";
import { myReferrals, referralRules } from "@/lib/referrals";
import "@/styles/referrals.css";

export const metadata = { title: "Refer people" };

export default async function ReferralsPage() {
  const { email } = await getCmsContext();
  const rules = await referralRules();
  if (!rules) redirect("/dashboard");
  const me = await myReferrals(email);
  const link = me.code
    ? new URL(`/signup?ref=${me.code}`, env().NEXT_PUBLIC_SITE_URL ?? "https://dosinex.com").href
    : null;
  const earned = [
    me.cashOpenKobo > 0 && { value: formatNaira(me.cashOpenKobo), label: "To be sent to you", tone: "due" },
    me.cashPaidKobo > 0 && { value: formatNaira(me.cashPaidKobo), label: "Already sent to you", tone: "done" },
    me.creditKobo > 0 && { value: formatNaira(me.creditKobo), label: "Credit for your next plan", tone: "done" },
    me.discounts.length > 0 && {
      value: `${Math.max(...me.discounts)}% off`,
      label: me.discounts.length > 1 ? `Your next plan, and ${me.discounts.length - 1} more` : "Your next plan",
      tone: "done",
    },
    me.daysGiven > 0 && { value: `${me.daysGiven} days`, label: "Free Pro time added", tone: "done" },
  ].filter((x) => x !== false);

  return (
    <main className="cms-content">
      <h1 className="cms-title">Refer people</h1>
      <p className="ref-lead">
        You get <b>{describeReward(rules)}</b> you refer. It counts{" "}
        {rules.countsOn === "signup" ? "as soon as they join" : "when they first pay for a plan"}.
      </p>

      <section className="cms-section" aria-labelledby="ref-code">
        <h2 id="ref-code">{me.code ? "Your code" : "Choose your code"}</h2>
        <ReferralCodeForm code={me.code} fixed={me.codeFixed} />
        {link && (
          <div className="ref-link">
            <span>{link}</span>
            <CopyLink url={link} className="sp-btn sp-btn--primary" />
          </div>
        )}
      </section>

      <section className="cms-section" aria-labelledby="ref-earned">
        <h2 id="ref-earned">What you have earned</h2>
        {earned.length ? (
          <ul className="ref-earned">
            {earned.map((x) => (
              <li key={x.label} data-tone={x.tone}>
                <b>{x.value}</b>
                <span>{x.label}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing yet. Share your code to start earning.</p>
        )}
        {me.cashOpenKobo > 0 && <p className="ref-note">The Dosinex team will contact you to arrange the transfer.</p>}
      </section>

      <section className="cms-section" aria-labelledby="ref-people">
        <h2 id="ref-people">People you referred</h2>
        {me.people.length ? (
          <>
            <p className="ref-note">
              {me.joined} joined, {me.counted} counted.
            </p>
            <ul className="ref-people">
              {me.people.map((p, i) => (
                <li key={i}>
                  <div>
                    <b>{p.name}</b>
                    <span>
                      Joined <LocalTime iso={p.joinedAt} format="date" />
                    </span>
                  </div>
                  <span className="ref-tag" data-tone={p.counted ? "done" : "waiting"}>
                    {p.counted ? "Counted" : "Not paid yet"}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>Nobody has joined with your code yet.</p>
        )}
      </section>
    </main>
  );
}
