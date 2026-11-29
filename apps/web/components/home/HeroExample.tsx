"use client";

import { useEffect, useState } from "react";
import { Photo } from "./Photo";

/*
 * The hero's example page (canvas: Home · light). Five people from different professions, so it is clear Dosinex is
 * for any kind of work. It moves to the next one every few seconds until someone picks one, never moves for people who
 * ask for reduced motion, and the photo and details fade in when it changes.
 */

type Person = {
  label: string;
  slug: string;
  first: string;
  name: string;
  line: string;
  status: string;
  photo: string;
  photoAlt: string;
  focus: string;
  skills: string[];
  years: number;
  projects: number;
  certs: number;
  work: { img: string; alt: string; year: string; title: string; sub: string }[];
  xp: { role: string; org: string; when: string }[];
  proof: string;
};

const P = "/stock/people/";

export const HERO_PEOPLE: Person[] = [
  {
    label: "Civil engineer",
    slug: "chidi",
    first: "Chidi",
    name: "Chidi O.",
    line: "Civil engineer, roads and drainage. Enugu, 9 years.",
    status: "Open to contract work",
    photo: `${P}engineer.jpg`,
    photoAlt: "A civil engineer in a yellow hard hat at a building site",
    focus: "50% 30%",
    skills: ["Site supervision", "Road construction", "AutoCAD"],
    years: 9,
    projects: 14,
    certs: 3,
    work: [
      {
        img: `${P}road.jpg`,
        alt: "A paving crew laying a road surface",
        year: "2023",
        title: "Road rehabilitation, 6.2 km",
        sub: "Lead site engineer, Enugu State",
      },
      {
        img: `${P}drain.jpg`,
        alt: "An excavator on a road widening site",
        year: "2021",
        title: "Culvert and side drains",
        sub: "Site engineer, Awka",
      },
    ],
    xp: [
      { role: "Lead site engineer", org: "Enugu State Roads", when: "2021 to now" },
      { role: "Site engineer", org: "Awka Civil Works", when: "2017 to 2021" },
    ],
    proof: "COREN registered engineer, certificate scan attached",
  },
  {
    label: "Product designer",
    slug: "amaka",
    first: "Amaka",
    name: "Amaka O.",
    line: "Product designer, mobile banking. Lagos, 6 years.",
    status: "Open to full-time roles",
    photo: `${P}woman-desk.jpg`,
    photoAlt: "A product designer working at her desk",
    focus: "60% 35%",
    skills: ["Figma", "User research", "Design systems"],
    years: 6,
    projects: 11,
    certs: 2,
    work: [
      {
        img: `${P}freelancer.jpg`,
        alt: "A designer working on a laptop by a window",
        year: "2024",
        title: "Savings app redesign",
        sub: "Lead designer, 40% fewer drop-offs",
      },
      {
        img: `${P}charts.jpg`,
        alt: "Printed charts beside a laptop",
        year: "2022",
        title: "Merchant dashboard",
        sub: "Product designer, fintech",
      },
    ],
    xp: [
      { role: "Senior product designer", org: "a Lagos fintech", when: "2022 to now" },
      { role: "UI designer", org: "an agency in Yaba", when: "2019 to 2022" },
    ],
    proof: "Case studies with before-and-after screens",
  },
  {
    label: "Accountant",
    slug: "tunde",
    first: "Tunde",
    name: "Tunde A.",
    line: "Chartered accountant, audit and IFRS. Abuja, 7 years.",
    status: "Open to work",
    photo: `${P}charts.jpg`,
    photoAlt: "Financial charts and a calculator beside a laptop",
    focus: "50% 50%",
    skills: ["IFRS", "Audit", "Consolidation"],
    years: 7,
    projects: 9,
    certs: 2,
    work: [
      {
        img: `${P}ledger.jpg`,
        alt: "A calculator and printed charts on a desk",
        year: "2023",
        title: "Group consolidation",
        sub: "Lead, 4 subsidiaries",
      },
      {
        img: `${P}handshake.jpg`,
        alt: "Two people shaking hands across a desk",
        year: "2022",
        title: "Year-end audit close-out",
        sub: "Audit senior",
      },
    ],
    xp: [
      { role: "Finance lead", org: "a food manufacturer", when: "2024 to now" },
      { role: "Audit senior", org: "a Big Four firm", when: "2018 to 2024" },
    ],
    proof: "ICAN member, certificate scan attached",
  },
  {
    label: "Software developer",
    slug: "bola",
    first: "Bola",
    name: "Bola K.",
    line: "Backend developer, payments. Ibadan, 5 years.",
    status: "Open to remote work",
    photo: `${P}freelancer.jpg`,
    photoAlt: "A developer working on a laptop by a window",
    focus: "50% 40%",
    skills: ["Node.js", "PostgreSQL", "Payments"],
    years: 5,
    projects: 8,
    certs: 1,
    work: [
      {
        img: `${P}charts.jpg`,
        alt: "Charts on a laptop screen",
        year: "2024",
        title: "Collections API",
        sub: "Built it, 2m requests a day",
      },
      {
        img: `${P}ledger.jpg`,
        alt: "Printed reports on a desk",
        year: "2022",
        title: "Reconciliation service",
        sub: "Backend engineer",
      },
    ],
    xp: [
      { role: "Backend engineer", org: "a payments startup", when: "2022 to now" },
      { role: "Developer", org: "a logistics company", when: "2020 to 2022" },
    ],
    proof: "Code samples linked from each project",
  },
  {
    label: "Recruiter",
    slug: "kemi",
    first: "Kemi",
    name: "Kemi A.",
    line: "Talent partner, finance and tech hiring. Lagos, 8 years.",
    status: "Open to consulting",
    photo: `${P}handshake.jpg`,
    photoAlt: "Two people shaking hands across a desk after an interview",
    focus: "50% 40%",
    skills: ["Sourcing", "Interviewing", "Onboarding"],
    years: 8,
    projects: 12,
    certs: 2,
    work: [
      {
        img: `${P}woman-desk.jpg`,
        alt: "A new hire at her desk",
        year: "2024",
        title: "Hired a 12-person product team",
        sub: "In 10 weeks, fintech",
      },
      {
        img: `${P}ledger.jpg`,
        alt: "Hiring reports on a desk",
        year: "2023",
        title: "Graduate programme",
        sub: "30 hires across 3 cities",
      },
    ],
    xp: [
      { role: "Talent partner", org: "Northstar Hiring", when: "2021 to now" },
      { role: "Recruiter", org: "a staffing firm", when: "2017 to 2021" },
    ],
    proof: "References from hiring managers on request",
  },
];

const ROTATE_MS = 4500;

export function HeroExample() {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    if (picked || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setI((x) => (x + 1) % HERO_PEOPLE.length), ROTATE_MS);
    return () => clearInterval(timer);
  }, [picked]);

  const p = HERO_PEOPLE[i]!;
  return (
    <>
      <div className="hx-tabs" role="tablist" aria-label="See an example page">
        {HERO_PEOPLE.map((x, k) => (
          <button
            key={x.slug}
            type="button"
            role="tab"
            aria-selected={k === i}
            onClick={() => {
              setI(k);
              setPicked(true);
            }}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className="hm-card hx-card" role="tabpanel" aria-label={`Example page: ${p.name}, ${p.label}`}>
        <div className="hx-bar">
          <i />
          <i />
          <i />
          <span>
            dosinex.com/<b>{p.slug}</b>
          </span>
          <span className="hm-chip" style={{ fontSize: "11px" }}>
            Example page
          </span>
        </div>
        {/* A new key per person replays the fade, so a change never jumps. */}
        <div className="hx-photo" key={`photo-${p.slug}`}>
          <Photo src={p.photo} alt={p.photoAlt} preload={i === 0} focus={p.focus} />
        </div>
        <div className="hx-body" key={`body-${p.slug}`}>
          <span className="hm-chip hx-status">{p.status}</span>
          <div>
            <b className="hx-name">{p.name}</b>
            <div className="hx-line">{p.line}</div>
          </div>
          <div className="hx-skills">
            {p.skills.map((k) => (
              <span key={k} className="hm-chip hm-chip-plain">
                {k}
              </span>
            ))}
          </div>
          <div className="hx-stats">
            <div>
              <b>{p.years}</b>
              <span>years</span>
            </div>
            <div>
              <b>{p.projects}</b>
              <span>projects</span>
            </div>
            <div>
              <b>{p.certs}</b>
              <span>certificates</span>
            </div>
          </div>
          <b className="hx-label">Projects</b>
          <div className="hx-work">
            {p.work.map((w) => (
              <div key={w.title}>
                <div className="hx-work-img">
                  <Photo src={w.img} alt={w.alt} />
                  <span className="hm-chip">{w.year}</span>
                </div>
                <b>{w.title}</b>
                <span>{w.sub}</span>
              </div>
            ))}
          </div>
          <b className="hx-label">Experience and proof</b>
          <div className="hx-xp">
            {p.xp.map((x) => (
              <div key={x.role}>
                <span>
                  <b>{x.role}</b> <span className="hx-muted">· {x.org}</span>
                </span>
                <span className="hx-muted">{x.when}</span>
              </div>
            ))}
            <div className="hx-proof">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>{p.proof}</span>
            </div>
          </div>
          <div className="hx-actions">
            <span className="hm-btn hm-btn-primary">Message {p.first}</span>
            <span className="hm-btn hm-btn-ghost">Download CV</span>
          </div>
        </div>
      </div>
    </>
  );
}
