import {
  type PassNow,
  type SharedHours,
  sayExtraScreenshots,
  saySpace,
  sayTime,
  type VideoAllowance,
} from "@dosinex/recall";
import { Radio, UserPlus } from "lucide-react";
import Link from "next/link";
import type { TimeLeft } from "@/lib/pass-time";
import { PlanCoin } from "./plan-coin";
import { Pic } from "./site/pic";
import { metal } from "./tier-tag";
import { Day } from "./ui";
import "./ticket.css";

/** The pass someone has, as the ticket it is: what is left on it and what to do with it. */
export function MyPass({
  pass,
  left,
  owner,
  can,
  full,
  selling,
}: {
  pass: PassNow;
  left: TimeLeft;
  /** When the hours can be shared, what is left for the owner is what they have not given away. */
  owner: SharedHours["owner"];
  can?: VideoAllowance | null;
  /** On My pass, with everything it gives. On Home, one line. */
  full?: boolean;
  selling: boolean;
}) {
  const tier = pass.tier;
  const mine = owner ? owner.leftSeconds : pass.liveSecondsLeft;
  const of = owner ? owner.ownSeconds + owner.leftSeconds : pass.liveSeconds;
  const practices = `${pass.practicesLeft} of ${pass.practices}`;
  return (
    <section className="owned" aria-label="Your pass" data-tier={metal(tier)}>
      <div className="stub">
        {tier && <Pic className="rose" src={`/site/rose-${metal(tier)}.svg`} alt="" />}
        {tier && <PlanCoin tier={tier} left={left.part} size={58} />}
        <p>
          <b>{tier ? `${tier} pass` : "Your pass"}</b>
          {left.text}
        </p>
      </div>
      <div className="own-in">
        <p>
          <b className="big">{sayTime(mine)}</b>
          <span className="mut">
            of live help left{owner && owner.people.length > 0 && " for you"}, out of {sayTime(of)}
          </span>
        </p>
        {full ? (
          <dl>
            <div>
              <dt>Ends</dt>
              <dd>
                <Day at={pass.endsAt} />
              </dd>
            </div>
            <div>
              <dt>Practices left</dt>
              <dd>{practices}</dd>
            </div>
            {pass.screenshots && (
              <div>
                <dt>Free screenshots left</dt>
                <dd>
                  {pass.screenshots.left} of {pass.screenshots.of}
                </dd>
              </div>
            )}
            {can && (
              <>
                <div>
                  <dt>Video downloads left</dt>
                  <dd>{can.downloads ? `${can.downloads.left} of ${can.downloads.of}` : "No limit"}</dd>
                </div>
                <div>
                  <dt>Online space used</dt>
                  <dd>
                    {saySpace(Math.min(can.space.usedBytes, can.space.ofBytes) / 1e6)} of{" "}
                    {saySpace(can.space.ofBytes / 1e6)}
                  </dd>
                </div>
              </>
            )}
          </dl>
        ) : (
          <p className="mut">
            Ends <Day at={pass.endsAt} />. {practices} practices left. Time you do not use is gone when it ends.
          </p>
        )}
        {full && !!pass.screenshots?.minutes && <p className="mut">{sayExtraScreenshots(pass.screenshots.minutes)}</p>}
        <div className="btns">
          <Link className="btn primary" href="/live">
            <Radio size={18} aria-hidden /> Start a live call
          </Link>
          {owner && owner.canGive > 0 && (
            <Link className="btn" href={full ? "#who" : "/plan#who"}>
              <UserPlus size={18} aria-hidden /> Share hours
            </Link>
          )}
          {!full && selling && (
            <Link className="btn bare" href="/plan">
              Add more time
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
