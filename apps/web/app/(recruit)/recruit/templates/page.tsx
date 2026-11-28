import {
  BriefcaseBusiness,
  Calculator,
  Clock,
  GraduationCap,
  HardHat,
  ListChecks,
  PenLine,
  Stethoscope,
} from "lucide-react";
import Link from "next/link";
import { FilterBar } from "@/components/recruit/FilterBar";
import { KIND_LABEL } from "@/content/assessments";
import { TEMPLATES } from "@/content/assessment-templates";

export const metadata = { title: "Template library" };

const LOOK: Record<string, { icon: typeof Clock; color: string; bg: string; group: string }> = {
  accountant: { icon: Calculator, color: "#0891b2", bg: "#ecfeff", group: "finance" },
  "civil-engineer": { icon: HardHat, color: "#b45309", bg: "#fffbeb", group: "engineering" },
  nurse: { icon: Stethoscope, color: "#be185d", bg: "#fdf2f8", group: "health" },
  teacher: { icon: GraduationCap, color: "#4f46e5", bg: "#eef2ff", group: "teaching" },
  sales: { icon: BriefcaseBusiness, color: "#15803d", bg: "#f0fdf4", group: "sales" },
  administrator: { icon: ListChecks, color: "#475569", bg: "#f1f5f9", group: "office" },
  general: { icon: PenLine, color: "#7c3aed", bg: "#f5f3ff", group: "general" },
};

type Props = { searchParams: Promise<{ f?: string; s?: string; sort?: string; view?: string }> };

/** Starting points written by Dosinex. The recruiter edits every question before anything is sent. */
export default async function Templates({ searchParams }: Props) {
  const sp = await searchParams;
  const q = (sp.s ?? "").trim().toLowerCase();
  const list = TEMPLATES.filter((t) => !sp.f || LOOK[t.id]?.group === sp.f)
    .filter((t) => !q || `${t.label} ${t.title} ${t.items.map((i) => i.prompt).join(" ")}`.toLowerCase().includes(q))
    .sort((a, b) => (sp.sort === "short" ? a.timeLimitMin - b.timeLimitMin : a.label.localeCompare(b.label)));
  const grid = (sp.view ?? "grid") === "grid";
  const groups = ["engineering", "finance", "health", "teaching", "sales", "office", "general"];
  const kinds = (t: (typeof TEMPLATES)[number]) => [...new Set(t.items.map((i) => KIND_LABEL[i.kind]))].join(", ");
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href="/recruit/assessments">Assessments</Link> / Template library
          </div>
          <h1>Template library</h1>
          <p>Starting points written by Dosinex. You edit every question before anything is sent.</p>
        </div>
      </div>
      <FilterBar
        segments={[
          { value: "", label: "All", count: TEMPLATES.length },
          ...groups
            .filter((g) => TEMPLATES.some((t) => LOOK[t.id]?.group === g))
            .map((g) => ({
              value: g,
              label: g[0]!.toUpperCase() + g.slice(1),
              count: TEMPLATES.filter((t) => LOOK[t.id]?.group === g).length,
            })),
        ]}
        searchPlaceholder="Search templates, skills or roles"
        sorts={[
          { value: "", label: "Name" },
          { value: "short", label: "Shortest first" },
        ]}
        views
        defaultView="grid"
      />
      {list.length === 0 && <p className="hr-muted">No template matches. Try fewer words, or start from your brief.</p>}
      <div className={grid ? "tp-grid" : "tp-list"}>
        {list.map((t) => {
          const L = LOOK[t.id] ?? LOOK.general!;
          const Icon = L.icon;
          return (
            <article key={t.id} className="hr-card tp-card">
              <div className="tp-band" style={{ background: L.bg }}>
                <span className="tp-ic" style={{ background: L.color }}>
                  <Icon size={20} color="#fff" aria-hidden="true" />
                </span>
                <span>
                  <b style={{ color: L.color }}>{t.label}</b>
                  <small>{kinds(t)}</small>
                </span>
              </div>
              <div className="tp-body">
                <b className="tp-title">{t.title}</b>
                <span className="tp-desc">{t.items[0]?.prompt}</span>
                <span className="tp-meta">
                  <span>
                    <Clock size={14} aria-hidden="true" /> {t.timeLimitMin} min
                  </span>
                  <span>
                    <ListChecks size={14} aria-hidden="true" /> {t.items.length} questions
                  </span>
                </span>
              </div>
              <div className="tp-foot">
                <Link href={`/recruit/assessments?template=${t.id}#new`} className="sp-btn sp-btn--primary hr-sm">
                  Use for a role
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      <p className="hr-fine">Templates never claim to be validated tests. You own what you send.</p>
    </main>
  );
}
