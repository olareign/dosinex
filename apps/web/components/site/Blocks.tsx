import { Check, Minus, Search, Sparkles, UserRound, Users } from "lucide-react";
import type { ReactNode } from "react";
import { MarketingButton } from "@/components/marketing/MarketingButton";
import { formatNaira, PRODUCTS, RECRUITER_TRIAL_DAYS } from "@/content/billing";
import { MAX_TAILORED, MAX_TAILORED_PRO, PRO_GROQ_DAILY_RUNS, TAILOR_ENGINES } from "@/content/tailor";

/*
 * The building blocks of the public site. Every claim here is something the product does today; prices and limits
 * come from the same constants the checkout and the app use, so the site can never promise what is not built.
 */

export function Section({
  children,
  tint,
  id,
  labelledBy,
}: {
  children: ReactNode;
  tint?: boolean;
  id?: string;
  labelledBy?: string;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={tint ? "ds-section ds-section--tint" : "ds-section"}>
      <div className="mk-wrap">{children}</div>
    </section>
  );
}

export function SectionHead({
  id,
  title,
  lead,
  kicker,
  center,
}: {
  id: string;
  title: string;
  lead?: string;
  kicker?: ReactNode;
  center?: boolean;
}) {
  return (
    <div className={center ? "ds-section-head ds-section-head--center" : "ds-section-head"}>
      {kicker && <span className="ds-kicker">{kicker}</span>}
      <h2 id={id} className="ds-h2">
        {title}
      </h2>
      {lead && <p className="ds-lead">{lead}</p>}
    </div>
  );
}

export function Ticks({ items }: { items: readonly ReactNode[] }) {
  return (
    <ul className="ds-list">
      {items.map((item, i) => (
        <li key={i}>
          <Check size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Who Dosinex is for, side by side: the professional's path and the hiring team's path. */
export function TwoPaths() {
  return (
    <div className="ds-paths">
      <article className="ds-path" aria-labelledby="path-pro">
        <span className="ds-kicker">
          <UserRound size={18} aria-hidden="true" /> For professionals
        </span>
        <h3 id="path-pro" className="ds-h2">
          A page that shows your work, and a CV for every job
        </h3>
        <Ticks
          items={[
            <>
              <b>Your work, with proof.</b> Projects with your role, dates, photos and links; certificates with scans.
            </>,
            <>
              <b>A CV tailored to each job.</b> Paste the job; AI rewrites your CV around it using only what is on your
              page.
            </>,
            <>
              <b>Found by people who are hiring.</b> Switch it on and hiring teams can find you by what you have done.
              Their messages land in your Leads.
            </>,
          ]}
        />
        <div className="ds-actions">
          <MarketingButton href="/signup">Create your page, free</MarketingButton>
          <MarketingButton href="/product" variant="ghost">
            What you get
          </MarketingButton>
        </div>
      </article>
      <article className="ds-path ds-path--hiring" aria-labelledby="path-hiring">
        <span className="ds-kicker">
          <Users size={18} aria-hidden="true" /> For hiring teams
        </span>
        <h3 id="path-hiring" className="ds-h2">
          Find people by the work they have actually done
        </h3>
        <Ticks
          items={[
            <>
              <b>Ask in plain words.</b> &ldquo;Site engineer in Abuja, 5 years, roads.&rdquo; The assistant turns it
              into a search.
            </>,
            <>
              <b>See why each person matches.</b> Every match says where on their page the evidence is, and what is
              not shown.
            </>,
            <>
              <b>Shortlist, compare, message.</b> Keep notes, compare side by side, and write to people directly.
            </>,
          ]}
        />
        <div className="ds-actions">
          <MarketingButton href="/signup?as=recruiter" onDark>
            Start a {RECRUITER_TRIAL_DAYS}-day free trial
          </MarketingButton>
          <MarketingButton href="/hiring" variant="ghost" onDark>
            How it works
          </MarketingButton>
        </div>
      </article>
    </div>
  );
}

export function Steps({ steps }: { steps: readonly { title: string; text: string }[] }) {
  return (
    <ol className="ds-steps">
      {steps.map((s) => (
        <li key={s.title} className="ds-step">
          <h3 className="ds-h3">{s.title}</h3>
          <p>{s.text}</p>
        </li>
      ))}
    </ol>
  );
}

/** A search result drawn the way the recruiter screen draws it: the evidence and the gaps, not a score. */
export function ResultCard() {
  return (
    <div className="ds-card ds-result" aria-hidden="true">
      <div className="ds-result-q">
        <Search size={15} strokeWidth={2} /> Searched for <b>IFRS, audit, Abuja, 5+ years</b>
      </div>
      <div className="ds-person-head">
        <span className="ds-avatar">NE</span>
        <div>
          <b>Ngozi Eze</b>
          <span>Chartered Accountant, Abuja</span>
        </div>
      </div>
      <ul className="ds-evidence">
        <li>
          <Check size={15} strokeWidth={2.5} />
          <span>
            <b>7 years</b> of experience
          </span>
        </li>
        <li>
          <Check size={15} strokeWidth={2.5} />
          <span>
            <b>IFRS</b> listed as a key skill
          </span>
        </li>
        <li>
          <Check size={15} strokeWidth={2.5} />
          <span>
            <b>Audit</b> as Audit Senior at Okon &amp; Partners, 2018 to 2024
          </span>
        </li>
        <li className="is-missing">
          <Minus size={15} strokeWidth={2.5} />
          <span>
            <b>SAP</b> not shown on the page
          </span>
        </li>
      </ul>
      <hr />
      <div className="ds-result-actions">
        <span className="ds-fake-btn">View page</span>
        <span className="ds-fake-btn ds-fake-btn--primary">Save to shortlist</span>
      </div>
    </div>
  );
}

/** The three ways to use Dosinex and what each costs, from the same constants the checkout uses. */
export function PriceSummary() {
  const plans = [
    {
      id: "free",
      for: "For everyone",
      name: "Free",
      amount: "₦0",
      per: "for good",
      points: [
        "Your page, CV downloads and enquiries",
        `AI tailoring, ${TAILOR_ENGINES.groq.dailyRuns} a day`,
        `Keep ${MAX_TAILORED} tailored CVs`,
        "Choose whether hiring teams can find you",
      ],
      cta: { href: "/signup", label: "Create your page" },
    },
    {
      id: "pro",
      for: "For professionals applying now",
      name: "Pro pass",
      amount: formatNaira(PRODUCTS.talent_30.amountKobo),
      per: `for 30 days, or ${formatNaira(PRODUCTS.talent_7.amountKobo)} for 7. Never renews by itself.`,
      points: [
        "Everything in Free",
        `Up to ${PRO_GROQ_DAILY_RUNS} AI tailorings a day`,
        `Keep ${MAX_TAILORED_PRO} tailored CVs, one per application`,
        "Card, bank transfer or USSD",
      ],
      cta: { href: "/signup", label: "Start free, upgrade any time" },
      featured: true,
    },
    {
      id: "hiring",
      for: "For hiring teams",
      name: "Recruiter",
      amount: formatNaira(PRODUCTS.recruiter_30.amountKobo),
      per: `a month after a ${RECRUITER_TRIAL_DAYS}-day free trial. No card to start.`,
      points: [
        "Search people who chose to be found",
        "Evidence and gaps for every match",
        "Shortlist, compare and keep notes",
        "Message people directly",
      ],
      cta: { href: "/signup?as=recruiter", label: "Start free trial" },
    },
  ];
  return (
    <div className="ds-prices">
      {plans.map((p) => (
        <article
          key={p.id}
          id={p.id === "hiring" ? "hiring" : undefined}
          className={p.featured ? "ds-price ds-price--featured" : "ds-price"}
          aria-labelledby={`price-${p.id}`}
        >
          <span className="ds-price-for">{p.for}</span>
          <h3 id={`price-${p.id}`} className="ds-h3">
            {p.name}
          </h3>
          <div>
            <p className="ds-price-amount">{p.amount}</p>
            <p className="ds-price-per">{p.per}</p>
          </div>
          <Ticks items={p.points} />
          <MarketingButton href={p.cta.href} variant={p.featured ? "primary" : "ghost"}>
            {p.cta.label}
          </MarketingButton>
        </article>
      ))}
    </div>
  );
}

export function CloseBand({
  title,
  text,
  primary,
  secondary,
}: {
  title: string;
  text: string;
  primary: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <Section>
      <div className="ds-close">
        <div className="ds-stack">
          <h2 className="ds-h2">{title}</h2>
          <p className="ds-lead">{text}</p>
        </div>
        <div className="ds-actions">
          <MarketingButton href={primary.href} onDark>
            {primary.label}
          </MarketingButton>
          {secondary && (
            <MarketingButton href={secondary.href} variant="ghost" onDark>
              {secondary.label}
            </MarketingButton>
          )}
        </div>
      </div>
    </Section>
  );
}

export const SparkIcon = () => <Sparkles size={18} aria-hidden="true" />;
