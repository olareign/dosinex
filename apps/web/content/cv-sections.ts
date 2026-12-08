export type CvSection = { id: string; label: string; note: string; state: "done" | "todo" | "empty"; href: string };

type Input = {
  profile: { name: string; headline: string; summary: string; location: string };
  experiences: number;
  projects: { total: number; bare: number };
  education: number;
  certifications: number;
};

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What goes into the CV, in reading order, with what each section still needs. */
export function cvSections(d: Input): { items: CvSection[]; done: number; percent: number } {
  const { name, headline, summary, location } = d.profile;
  const about = [name, headline, location].every((v) => v.trim());
  const list = (id: string, label: string, n: number, one: string, many?: string): CvSection => ({
    id,
    label,
    note: n ? count(n, one, many) : "Nothing added yet",
    state: n ? "done" : "empty",
    href: `/dashboard/${id}`,
  });
  const { total, bare } = d.projects;
  const items: CvSection[] = [
    {
      id: "about",
      label: "About you",
      note: about ? "Name, headline and location" : "Add your headline and location",
      state: about ? "done" : "todo",
      href: "/dashboard/profile",
    },
    {
      id: "summary",
      label: "Summary",
      note: summary.trim() ? "Written" : "A few lines about your work",
      state: summary.trim() ? "done" : "todo",
      href: "/dashboard/profile",
    },
    list("experiences", "Experience", d.experiences, "role"),
    bare
      ? {
          id: "projects",
          label: "Projects",
          note: `${count(bare, "project")} with no photo or link`,
          state: "todo",
          href: "/dashboard/projects",
        }
      : list("projects", "Projects", total, "project"),
    list("education", "Education", d.education, "entry", "entries"),
    list("certifications", "Certificates", d.certifications, "certificate"),
  ];
  const done = items.filter((i) => i.state === "done").length;
  return { items, done, percent: Math.round((done / items.length) * 100) };
}
