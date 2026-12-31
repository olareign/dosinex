import { hoursNow, type HoursNow, type PlanNow, sayTime } from "@dosinex/recall";
import Link from "next/link";
import { clock } from "@/lib/words";

export const headline = ({ state, leftSeconds, usedSeconds }: HoursNow): string => {
  const left = sayTime(leftSeconds ?? 0);
  switch (state) {
    case "fine":
    case "low":
      return `${left} left`;
    case "last":
      return `You have ${left} left`;
    case "out":
      return "Your live time is used up";
    case "none":
    case "unlimited":
      return `${sayTime(usedSeconds)} used`;
  }
};

/** Live time used and left, at the top of every page, because it is what a pass is for. It leads to My pass. */
export function Hours({ plan }: { plan: PlanNow }) {
  const now = hoursNow(plan);
  const { state, usedSeconds, ofSeconds, part } = now;
  // Without a pass there is nothing to count. The button beside it says how to get one.
  if (state === "none") return null;
  return (
    <Link href="/plan" className="hours" data-state={state}>
      <b>{headline(now)}</b>
      {ofSeconds > 0 ? (
        <>
          <span className="used">
            {sayTime(usedSeconds)} used of {sayTime(ofSeconds)}
          </span>
          <span className="meter" aria-hidden>
            <i style={{ width: `${part * 100}%` }} />
          </span>
        </>
      ) : (
        <span className="used">No limit on live time for now</span>
      )}
      {plan.selling && (state === "low" || state === "last" || state === "out") && (
        <span className="do">Add more time</span>
      )}
    </Link>
  );
}

/** From this much left, a call counts down to its end. */
export const COUNTDOWN = 30 * 60;
export const endsIn = (seconds: number) => `Your live time ends in ${clock(seconds)}`;

/** The last half hour of a pass, on the call itself. The last ten minutes stand out more. */
export function Ending({ seconds }: { seconds: number }) {
  const [minutes, rest] = clock(seconds).split(":");
  return (
    <p className="ending" role="timer" data-last={seconds <= 600 || undefined}>
      <b>
        Your live time ends in {minutes}
        <i>:</i>
        {rest}
      </b>
      <Link href="/plan" target="_blank">
        Add more time
      </Link>
      {/* Read out once at each mark, not every second. */}
      <span className="sr" role="status">
        {seconds <= 600 ? "10 minutes of live time left" : "30 minutes of live time left"}
      </span>
    </p>
  );
}
