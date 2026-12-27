import { Frame, GoodToKnow, Prices } from "@/components/site/frame";
import { env } from "@/lib/env";
import { frontDoor } from "@/lib/front-door";
import { listed } from "@/lib/site";

export const metadata = listed(
  "/pricing",
  "Interview pass prices in naira",
  "Buy a Dosinex Recall pass for the days you are interviewing and pay in naira. Nothing renews by itself, and your stories stay yours when it ends.",
);
const QUESTIONS = [
  [
    "What happens when my pass ends?",
    "You can still open your stories, cue words and recordings. You’ll need a new pass for live calls and more practices.",
  ],
  [
    "What if I don’t use all my hours?",
    "Use them before the pass ends. Hours left over then are gone, and the next pass comes with its own.",
  ],
  [
    "Do videos cost extra?",
    "No. Recording is part of every pass, and of the free plan. A pass gives you longer videos, more downloads and more online space. Downloading the same video again is free.",
  ],
  [
    "Is this included in Dosinex Pro?",
    "No. Pro is for your portfolio and CV. Recall has its own pass on the same account.",
  ],
] as const;

export default async function PricingPage() {
  const door = await frontDoor();
  return (
    <Frame
      here="/pricing"
      dosinex={env().DOSINEX_URL}
      passes={door.passes}
      free={door.freePractices}
      invite={door.install}
      desktop={door.desktop}
      top={
        <div className="w hh">
          <span className="pill">
            <svg className="i" viewBox="0 0 24 24">
              <path d="M5 12.500l4.500 4.500L19 7.500" />
            </svg>
            Nothing renews by itself
          </span>
          <h1>Pay only while you’re interviewing</h1>
          <p className="m">
            Buy a pass for the time you need. When it ends, it ends, and your stories are still yours.
          </p>
        </div>
      }
    >
      <Prices
        passes={door.passes}
        selling={door.selling}
        sharing={door.sharing}
        free={door.freePractices}
        video={door.freeVideo}
      />
      <GoodToKnow items={QUESTIONS} />
    </Frame>
  );
}
