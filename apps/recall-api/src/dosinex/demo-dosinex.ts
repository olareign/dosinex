import type { CvFacts, CvList } from "@dosinex/recall";
import type { DosinexPort } from "./dosinex.port.js";

/** Made-up CVs for the demo's made-up person. Nothing here is real. */
const base: CvFacts = {
  id: "main",
  label: "Main CV",
  jobTitle: "",
  jobCompany: "",
  headline: "Backend engineer who keeps payments running",
  summary: "Eight years building and looking after payment systems.",
  skills: ["Node.js", "PostgreSQL", "Redis"],
  roles: [
    {
      id: "r1",
      role: "Senior backend engineer",
      company: "Larkfield Pay",
      from: "2021",
      to: "2026",
      notes: "Looked after payouts for 400 sellers and led a team of three.",
    },
    {
      id: "r2",
      role: "Software engineer",
      company: "Copper Lane",
      from: "2018",
      to: "2021",
      notes: "Built the stock and order services for a small online shop.",
    },
  ],
  projects: [
    {
      id: "p1",
      title: "One login for the seller app",
      role: "Lead engineer",
      from: "2023",
      to: "2024",
      notes: "Moved three separate logins into one. Sign-in complaints fell by 60%.",
    },
  ],
  certifications: [],
  education: [
    {
      id: "e1",
      qualification: "BSc Computer Science",
      institution: "Northbridge University",
      from: "2014",
      to: "2018",
    },
  ],
};
const CVS: Record<string, CvFacts> = {
  main: base,
  "demo-backend": {
    ...base,
    id: "demo-backend",
    label: "Backend engineer",
    jobTitle: "Backend engineer",
    jobCompany: "Harbour Pay",
    skills: ["Node.js", "PostgreSQL", "Kafka"],
  },
  "demo-lead": {
    ...base,
    id: "demo-lead",
    label: "Team lead",
    jobTitle: "Engineering team lead",
    jobCompany: "Quillstone",
    skills: ["Mentoring", "Hiring", "PostgreSQL"],
  },
};
const day = "2026-12-01T09:00:00.000Z";

export class DemoDosinex implements DosinexPort {
  /** Nobody signs in to the demo with a password. */
  async signIn() {
    return null;
  }
  async signUp() {
    return null;
  }
  /** Nothing is ever bought in the demo; the service refuses before it gets here. */
  async payStart() {
    return { refused: "off" as const };
  }
  async payCheck(): Promise<never> {
    throw new Error("The demo has no payments");
  }
  /** Nobody is behind the demo, so nothing is ever sent. */
  async letter() {
    return "off" as const;
  }
  async list(): Promise<CvList> {
    return {
      page: { slug: "tobi-demo", name: "Tobi Adeyemi" },
      cvs: Object.values(CVS).map((c) => ({
        id: c.id,
        name: c.label,
        jobTitle: c.jobTitle,
        jobCompany: c.jobCompany,
        updatedAt: day,
      })),
    };
  }
  async cv(_email: string, id: string) {
    return Object.hasOwn(CVS, id) ? CVS[id]! : null;
  }
  async page(_email: string, slug: string) {
    return slug === "tobi-demo" ? { ...base, id: "page", label: "Tobi Adeyemi" } : null;
  }
}
