import Link from "next/link";
import type { PlanTag } from "@/content/billing";
import { PlanCoin } from "./PlanCoin";

/** From here on the tag turns amber: the plan is about to end. */
const SOON_DAYS = 2;
export const endsSoon = (tag: PlanTag) => tag.daysLeft !== undefined && tag.daysLeft <= SOON_DAYS;
export const daysLeftLabel = (n: number) => `${n} ${n === 1 ? "day" : "days"} left`;

/** The plan someone is on, on every dashboard page. It opens Plan, and is simply not there without a plan. */
export function PlanBadge({ tag }: { tag: PlanTag }) {
  const time = tag.daysLeft === undefined ? null : daysLeftLabel(tag.daysLeft);
  return (
    <Link
      href="/dashboard/billing"
      className={`plan-badge${endsSoon(tag) ? " plan-badge--soon" : ""}`}
      aria-label={`${tag.name} plan${time ? `, ${time}` : ""}. Open Plan`}
    >
      <PlanCoin tier={tag.tier} left={tag.left} size={30} />
      <b>{tag.name}</b>
      {time && <small>{time}</small>}
    </Link>
  );
}
