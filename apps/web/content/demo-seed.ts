import { DEMO_SLUG_PREFIX, type SiteInput } from "./schemas";

/*
 * The demo's people. Every name, employer, number and address here is made up. Emails use the reserved `.invalid`
 * domain so nothing can ever be delivered to them, and WhatsApp numbers are all zeros.
 *
 * Covers more than one profession on purpose: Dosinex is for everyone, and recruiter search should show that.
 */

export const DEMO_EMAIL_DOMAIN = "demo.dosinex.invalid";
export const DEMO_TALENT_EMAIL = `professional@${DEMO_EMAIL_DOMAIN}`;
export const DEMO_RECRUITER_EMAIL = `recruiter@${DEMO_EMAIL_DOMAIN}`;
export const DEMO_RECRUITER = { name: "Kemi Adeyemi", company: "Brightpath Talent (demo)" };

export type DemoPerson = { slug: string; email: string; site: Omit<SiteInput, "updatedAt"> };

const person = (
  key: string,
  p: {
    name: string;
    headline: string;
    summary: string;
    location: string;
    years: number;
    availability?: string;
    competencies: string[];
    experiences: SiteInput["experiences"];
    projects: SiteInput["projects"];
    certifications?: SiteInput["certifications"];
    education?: SiteInput["education"];
    testimonials?: SiteInput["testimonials"];
  },
): DemoPerson => {
  const firstName = p.name.split(" ")[0]!;
  return {
    slug: `${DEMO_SLUG_PREFIX}${key}`,
    email: key === "tolu" ? DEMO_TALENT_EMAIL : `${key}@${DEMO_EMAIL_DOMAIN}`,
    site: {
      profile: {
        name: p.name,
        firstName,
        headline: p.headline,
        summary: p.summary,
        location: p.location,
        yearsExperience: p.years,
        ...(p.availability ? { availability: p.availability } : {}),
        whatsapp: "2340000000000",
        whatsappMessage: `Hi ${firstName}, I saw your profile on Dosinex and would like to talk.`,
        publicEmail: key === "tolu" ? DEMO_TALENT_EMAIL : `${key}@${DEMO_EMAIL_DOMAIN}`,
      },
      competencies: p.competencies,
      experiences: p.experiences,
      projects: p.projects,
      certifications: p.certifications ?? [],
      education: p.education ?? [],
      testimonials: p.testimonials ?? [],
      settings: { status: "published", discoverable: true, showInShowcase: false },
    },
  };
};

export const DEMO_PEOPLE: DemoPerson[] = [
  person("tolu", {
    name: "Tolu Bankole",
    headline: "Backend Engineer, payments",
    summary:
      "Backend engineer with six years building payment and lending systems in Node.js and TypeScript. I care about reliable money movement: idempotent APIs, clean ledgers and webhooks that never double-charge.",
    location: "Lagos, Nigeria",
    years: 6,
    availability: "Open to full-time roles from January",
    competencies: ["Node.js", "TypeScript", "PostgreSQL", "Payment integration", "Redis", "AWS"],
    experiences: [
      {
        id: "x1",
        company: "Kudiflow Ltd",
        role: "Senior Backend Engineer",
        startYear: 2022,
        notes: "Lead on the payments team. Built the card and bank-transfer collection service handling ₦2bn a month.",
      },
      {
        id: "x2",
        company: "Ledgerline",
        role: "Backend Engineer",
        startYear: 2019,
        endYear: 2022,
        notes: "Built the loan repayment engine and its PostgreSQL ledger.",
      },
    ],
    projects: [
      {
        id: "p1",
        title: "Collections API",
        experienceId: "x1",
        location: "Lagos",
        category: "fintech",
        role: "Lead developer",
        scope: "Card, transfer and USSD collections with webhook verification and automatic reconciliation. Node.js, TypeScript, PostgreSQL, BullMQ.",
        startYear: 2023,
        endYear: 2024,
        status: "completed",
        featured: true,
      },
      {
        id: "p2",
        title: "Repayment scheduler",
        experienceId: "x2",
        location: "Lagos",
        category: "fintech",
        role: "Backend engineer",
        scope: "Daily repayment jobs with retries and a dead-letter queue. Redis and PostgreSQL.",
        startYear: 2020,
        endYear: 2021,
        status: "completed",
      },
    ],
    certifications: [{ id: "c1", title: "AWS Certified Developer – Associate", shortTitle: "AWS", issuer: "Amazon Web Services", year: 2023 }],
    education: [{ id: "e1", institution: "University of Lagos", qualification: "BSc Computer Science", startYear: 2014, endYear: 2018 }],
    testimonials: [
      {
        id: "t1",
        author: "Ada N.",
        role: "Head of Engineering",
        company: "Kudiflow Ltd",
        body: "Tolu rebuilt our webhooks and the duplicate-charge tickets stopped overnight.",
      },
    ],
  }),
  person("chidi", {
    name: "Chidi Okafor",
    headline: "Civil Engineer, roads and drainage",
    summary: "COREN-registered civil engineer. Nine years supervising road, culvert and drainage works for state ministries and private estates.",
    location: "Enugu, Nigeria",
    years: 9,
    availability: "Available for contract work",
    competencies: ["Site supervision", "Road construction", "Drainage design", "AutoCAD", "Quantity take-off"],
    experiences: [{ id: "x1", company: "Eastline Constructions", role: "Site Engineer", startYear: 2017, notes: "Supervised 14 km of asphalt road and culverts." }],
    projects: [
      { id: "p1", title: "Ngwo–Udi road rehabilitation", location: "Enugu", category: "road", role: "Resident engineer", scope: "6.2 km asphalt overlay with side drains.", startYear: 2022, endYear: 2023, status: "completed" },
    ],
    certifications: [{ id: "c1", title: "COREN Registered Engineer", shortTitle: "COREN", issuer: "COREN", year: 2019 }],
  }),
  person("ngozi", {
    name: "Ngozi Eze",
    headline: "Chartered Accountant",
    summary: "ICAN chartered accountant with seven years in audit and financial reporting for manufacturing and fintech firms. IFRS, tax and month-end close.",
    location: "Abuja, Nigeria",
    years: 7,
    competencies: ["IFRS", "Audit", "Tax", "Financial reporting", "Excel"],
    experiences: [{ id: "x1", company: "Okon & Partners", role: "Audit Senior", startYear: 2018, endYear: 2024, notes: "Led audits for 20+ clients." }],
    projects: [
      { id: "p1", title: "Fintech IFRS 9 adoption", location: "Abuja", category: "fintech", role: "Engagement lead", scope: "Moved a lender's loan book to IFRS 9 expected-credit-loss reporting.", startYear: 2023, endYear: 2023, status: "completed" },
    ],
    certifications: [{ id: "c1", title: "Associate Chartered Accountant", shortTitle: "ACA", issuer: "ICAN", year: 2019 }],
  }),
  person("amaka", {
    name: "Amaka Obi",
    headline: "Product Designer",
    summary: "Product designer focused on mobile banking and health apps for first-time smartphone users. Research, flows, design systems.",
    location: "Lagos, Nigeria",
    years: 4,
    availability: "Open to remote roles",
    competencies: ["Figma", "User research", "Design systems", "Prototyping"],
    experiences: [{ id: "x1", company: "Cliniq Health", role: "Product Designer", startYear: 2022, notes: "Designed the patient booking app." }],
    projects: [
      { id: "p1", title: "Clinic booking app", location: "Lagos", category: "healthcare", role: "Lead designer", scope: "End-to-end design of a booking app used by 40 clinics. Figma prototypes, usability tests in three cities.", startYear: 2023, endYear: 2024, status: "completed" },
    ],
  }),
  person("musa", {
    name: "Musa Bello",
    headline: "Registered Nurse, ICU",
    summary: "Critical-care nurse with five years in ICU and emergency care. BLS and ACLS certified.",
    location: "Kano, Nigeria",
    years: 5,
    competencies: ["Critical care", "Patient assessment", "BLS", "ACLS"],
    experiences: [{ id: "x1", company: "Northgate Specialist Hospital", role: "ICU Nurse", startYear: 2020, notes: "12-bed adult ICU." }],
    projects: [
      { id: "p1", title: "ICU handover checklist", location: "Kano", category: "healthcare", role: "Project lead", scope: "Introduced a shift handover checklist across the ICU.", startYear: 2024, status: "ongoing" },
    ],
    certifications: [{ id: "c1", title: "Advanced Cardiovascular Life Support", shortTitle: "ACLS", issuer: "Resuscitation Council", year: 2024 }],
  }),
  person("zainab", {
    name: "Zainab Yusuf",
    headline: "Growth Marketer",
    summary: "Growth marketer for consumer apps: paid social, referral programmes and lifecycle email. Three years at a Lagos edtech.",
    location: "Ibadan, Nigeria",
    years: 3,
    availability: "Open to full-time and contract",
    competencies: ["Paid social", "Email marketing", "Analytics", "Referral programmes"],
    experiences: [{ id: "x1", company: "Learnly", role: "Growth Marketer", startYear: 2022, notes: "Owned acquisition and lifecycle." }],
    projects: [
      { id: "p1", title: "Student referral programme", location: "Ibadan", category: "education", role: "Owner", scope: "Referral programme that brought in 18% of new paying students in its first quarter.", startYear: 2024, endYear: 2024, status: "completed" },
    ],
  }),
];
