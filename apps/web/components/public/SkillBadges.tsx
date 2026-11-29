import { BadgeCheck } from "lucide-react";

/*
 * "Skill checked" (canvas C4): skills this person proved by passing a hiring team's assessment on Dosinex, shown only
 * when they chose to. Same band on every page design.
 */
export function SkillBadges({
  badges,
}: {
  badges: { skill: string; company: string; scorePct: number; earnedAt: string }[];
}) {
  if (!badges.length) return null;
  return (
    <aside className="pub-skills" aria-label="Skills checked on Dosinex">
      <span className="pub-skills-lb">Skill checked on Dosinex</span>
      <ul>
        {badges.map((b) => (
          <li
            key={`${b.skill}-${b.earnedAt}`}
            title={`Passed ${b.company ? `${b.company}'s` : "a"} assessment with ${b.scorePct}%`}
          >
            <BadgeCheck size={16} aria-hidden="true" />
            <b>{b.skill}</b>
            <span>
              {b.scorePct}%{b.company ? ` · ${b.company}` : ""} · {new Date(b.earnedAt).getUTCFullYear()}
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
