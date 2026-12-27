import type { PassTier } from "@dosinex/recall";
import { useId } from "react";

/** Light, mid, deep, glint and engraving of each metal. Metal looks the same on a light page and a dark one. */
const METAL: Record<PassTier, [string, string, string, string, string]> = {
  Bronze: ["#ffe0c2", "#d08a52", "#8a4a1f", "#f0b483", "#5a2c10"],
  Silver: ["#ffffff", "#c3cad6", "#7d8798", "#eef1f6", "#465064"],
  Gold: ["#fff6c9", "#ecbd3f", "#a8740f", "#ffe58a", "#6b4504"],
};
/** One chevron, two or three, so the pass can be told without seeing colour. */
const CHEVRONS: Record<PassTier, number> = { Bronze: 1, Silver: 2, Gold: 3 };
const RING = 2 * Math.PI * 46;

/** The struck metal coin of a pass. The ring around it runs down with the time left (`left`, 1 to 0). */
export function PlanCoin({ tier, left, size }: { tier: PassTier; left: number; size: number }) {
  const id = useId();
  const [light, mid, deep, glint, cut] = METAL[tier];
  const n = CHEVRONS[tier];
  return (
    <svg className="coin" width={size} height={size} viewBox="0 0 100 100" aria-hidden>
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
      <circle cx="50" cy="50" r="46" fill="none" stroke="var(--line)" strokeWidth="6" />
      {left > 0 && (
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke={tier === "Silver" ? deep : mid}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(RING * left).toFixed(1)} ${RING.toFixed(1)}`}
          transform="rotate(-90 50 50)"
        />
      )}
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
