import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { cvSections } from "@/content/cv-sections";

const STATE = { done: "Done", todo: "Needs you", empty: "Empty" } as const;

export function CvSections({ data }: { data: ReturnType<typeof cvSections> }) {
  return (
    <section className="cvs" aria-label="What is in your CV">
      <div className="cvs-progress">
        <span>
          {data.done} of {data.items.length} sections done
        </span>
        <b>{data.percent}%</b>
        <i aria-hidden="true">
          <i style={{ width: `${data.percent}%` }} />
        </i>
      </div>
      <ul className="qk-list">
        {data.items.map((s) => (
          <li key={s.id}>
            <Link href={s.href} className="qk-row">
              <span className={`qk-dot qk-dot--${s.state}`} role="img" aria-label={STATE[s.state]} />
              <span>
                <b>{s.label}</b>
                <small>{s.note}</small>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
