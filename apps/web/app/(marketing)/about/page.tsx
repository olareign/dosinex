import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHead, Section, SectionHead } from "@/components/marketing/Sections";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "About",
  description:
    "What Dosinex is for, who it serves, and how it treats the people on it: you choose who finds you, and hiring teams see your work, not your phone number.",
  alternates: { canonical: "/about" },
};

const POINTS = [
  {
    title: "Your work, shown properly",
    text: "Projects with your role, dates, photos and certificates on one page, and a CV built only from what is on it. Free for any profession.",
  },
  {
    title: "Found for what you have done",
    text: "Hiring teams search by the work itself and see the evidence for every match, and what is missing. Being found is something you switch on.",
  },
  {
    title: "Fair checks when it matters",
    text: "Recruiters can send short assessments. You see what is recorded before you accept, nothing fails you automatically, and a person decides.",
  },
];

const DATA = [
  "You choose whether hiring teams can find you, and you can switch it off at any time.",
  "Recruiters see your page and your work. Your phone number and email are never shown to them; they reach you through Dosinex.",
  "Assessments record only what they say they record, and you see that list before you start.",
  "You can ask us to export or delete your data. The details are in the privacy policy.",
];

export default function AboutPage() {
  const email = env().SUPPORT_EMAIL;
  return (
    <>
      <PageHead
        eyebrow="About"
        title="Show your work. Get found for it."
        lead="Dosinex gives anyone with work to show a page for it, a CV tailored to every job, and a fair way for hiring teams to find them."
      />
      <Section>
        <SectionHead eyebrow="What it is for" title="Three things, done well" />
        <ul className="mk-cards mk-cards--3">
          {POINTS.map((p) => (
            <li key={p.title} className="mk-card mk-lift">
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ul>
      </Section>
      <Section tint>
        <SectionHead eyebrow="Your data" title="How we treat the people on Dosinex" />
        <ul className="mk-points" style={{ maxWidth: 760, margin: "0 auto" }}>
          {DATA.map((d) => (
            <li key={d}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>{d}</span>
            </li>
          ))}
        </ul>
        <p className="mk-muted" style={{ textAlign: "center", marginTop: 20 }}>
          Read the full <Link href="/privacy">privacy policy</Link> and the <Link href="/terms">terms of service</Link>.
        </p>
      </Section>
      <Section>
        <SectionHead eyebrow="Contact" title="Talk to us" />
        <p className="mk-muted" style={{ textAlign: "center", fontSize: 17 }}>
          {email ? (
            <>
              Questions, privacy requests or partnerships: email <a href={`mailto:${email}`}>{email}</a>.
            </>
          ) : (
            "Questions, privacy requests or partnerships: use the contact details published on this website."
          )}
        </p>
      </Section>
      <CtaBand />
    </>
  );
}
