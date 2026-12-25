import type { Metadata } from "next";
import { Frame, GoodToKnow, Prices } from "@/components/site/frame";
import { env } from "@/lib/env";
import { frontDoor } from "@/lib/front-door";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Passes for the days you are interviewing. Nothing renews by itself.",
};
const QUESTIONS = [
  [
    "What happens when my pass ends?",
    "You can still open your stories, cue words and recordings. You’ll need a new pass for live calls and more practices.",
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
      install={door.install}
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
      <Prices passes={door.passes} selling={door.selling} />
      <GoodToKnow items={QUESTIONS} />
    </Frame>
  );
}
