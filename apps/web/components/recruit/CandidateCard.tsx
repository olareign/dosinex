import { Check, Minus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Match } from "@/content/discovery";
import { initials } from "@/content/derive";
import { SaveButton } from "./SaveButton";

/** One search result: who they are, why they matched (with where), and what was asked for but not shown. */
export function CandidateCard({ match, saved, search }: { match: Match; saved: boolean; search: string }) {
  const c = match.candidate;
  const href = `/recruit/candidates/${c.slug}${search ? `?${search}` : ""}`;
  return (
    <article className="rc-card">
      <header className="rc-card-head">
        {c.avatar ? (
          <Image src={c.avatar} alt="" width={48} height={48} className="rc-avatar" />
        ) : (
          <span className="rc-avatar rc-avatar--initials" aria-hidden="true">
            {initials(c.name)}
          </span>
        )}
        <div className="rc-card-id">
          <h2>
            <Link href={href}>{c.name}</Link>
          </h2>
          <p>{c.headline}</p>
          <p className="rc-dim">
            {[c.location, c.yearsExperience ? `${c.yearsExperience} yrs` : "", c.availability].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>
      {(match.facts.length > 0 || match.evidence.length > 0 || match.missing.length > 0) && (
        <ul className="rc-why" aria-label="Why this person matches">
          {match.facts.map((f) => (
            <li key={f}>
              <Check size={14} aria-hidden="true" /> {f}
            </li>
          ))}
          {match.evidence.map((e) => (
            <li key={e.keyword}>
              <Check size={14} aria-hidden="true" /> <b>{e.keyword}</b> {e.where}
            </li>
          ))}
          {match.missing.map((k) => (
            <li key={k} className="rc-why-missing">
              <Minus size={14} aria-hidden="true" /> <b>{k}</b> not shown on the profile
            </li>
          ))}
        </ul>
      )}
      <footer className="rc-card-actions">
        <Link href={href} className="sp-btn sp-btn--ghost">
          View profile
        </Link>
        <SaveButton slug={c.slug} saved={saved} name={c.name} />
      </footer>
    </article>
  );
}
