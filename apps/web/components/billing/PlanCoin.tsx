import { useId } from "react";
import type { PlanTier } from "@/content/billing";

/** Light, mid, deep, glint and engraving of each metal. Metal looks the same on a light page and a dark one. */
const METAL: Record<PlanTier, [string, string, string, string, string]> = {
  starter: ["#ffe0c2", "#d08a52", "#8a4a1f", "#f0b483", "#5a2c10"],
  plus: ["#ffffff", "#c3cad6", "#7d8798", "#eef1f6", "#465064"],
  elite: ["#fff6c9", "#ecbd3f", "#a8740f", "#ffe58a", "#6b4504"],
  pro: ["#e0e2ff", "#8b8df5", "#4338ca", "#b9bbff", "#231c78"],
};
/** One chevron, two or three, so the plan can be told without seeing colour. */
const CHEVRONS: Record<PlanTier, number> = { starter: 1, plus: 2, elite: 3, pro: 2 };
const RING = 2 * Math.PI * 46;

/** A struck metal coin for a plan. The ring around it runs down with the time left (`left`, 1 to 0). */
export function PlanCoin({ tier, left = 1, size }: { tier: PlanTier; left?: number; size: number }) {
  const id = useId();
  const [light, mid, deep, glint, cut] = METAL[tier];
  const n = CHEVRONS[tier];
  return (
    <svg className="plan-coin" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset=".35" stopColor={mid} />
          <stop offset=".55" stopColor={deep} />
          <stop offset=".75" stopColor={glint} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <linearGradient id={`${id}face`} x1="1" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={glint} />
          <stop offset=".5" stopColor={mid} />
          <stop offset="1" stopColor={deep} />
        </linearGradient>
        <clipPath id={`${id}clip`}>
          <circle cx="50" cy="50" r="30" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill="none" stroke="var(--hairline)" strokeWidth="6" />
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke={tier === "elite" || tier === "starter" ? mid : deep}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${(RING * left).toFixed(1)} ${RING.toFixed(1)}`}
        transform="rotate(-90 50 50)"
      />
      <circle cx="50" cy="50" r="39" fill={`url(#${id}rim)`} stroke={cut} strokeWidth="1.2" />
      <circle
        cx="50"
        cy="50"
        r="34.8"
        fill="none"
        stroke={cut}
        strokeOpacity=".5"
        strokeWidth="3.4"
        strokeDasharray="1.3 3.26"
      />
      <circle cx="50" cy="50" r="30" fill={`url(#${id}face)`} stroke={cut} strokeOpacity=".6" />
      <g clipPath={`url(#${id}clip)`}>
        <path d="M58 10 76 10 42 95 24 95Z" fill="#fff" opacity=".25" />
      </g>
      {Array.from({ length: n }, (_, i) => {
        const y = 50 - (n - 1) * 7 + i * 14;
        const d = `M35 ${y + 4}L50 ${y - 7}L65 ${y + 4}V${y + 10}L50 ${y - 1}L35 ${y + 10}Z`;
        return (
          <g key={i}>
            <path d={d} fill={light} opacity=".7" transform="translate(0 1.5)" />
            <path d={d} fill={cut} />
          </g>
        );
      })}
    </svg>
  );
}
