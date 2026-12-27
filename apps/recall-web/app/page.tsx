import { Contours } from "@/components/site/art";
import { Facts, Frame, GoodToKnow, Prices } from "@/components/site/frame";
import { type Quote, Quotes } from "@/components/site/quotes";
import { Bring, CueWords, Features, Steps, Welcome } from "@/components/site/scenes";
import { env } from "@/lib/env";
import { frontDoor } from "@/lib/front-door";
import { listed } from "@/lib/site";

export const metadata = listed(
  "/",
  "Interview practice from your own stories",
  "Practise job interviews out loud, build answers from work you have really done, and keep short cue words beside you during the call. Start free.",
);

/** Placeholders to show the design. A sample never appears on the live site: replace each with a real tester's words. */
const QUOTES: Quote[] = [
  {
    text: "I stopped freezing on the first question. My own stories were already there.",
    name: "Tester’s name",
    role: "Product designer",
    photo: "/site/t1.jpg",
    sample: true,
  },
  {
    text: "It told me I kept leaving out the result. I fixed that in one evening.",
    name: "Tester’s name",
    role: "Data analyst",
    photo: "/site/t2.jpg",
    sample: true,
  },
  {
    text: "Four cue words beside the call. That was all I needed.",
    name: "Tester’s name",
    role: "Sales lead",
    photo: "/site/t4.jpg",
    sample: true,
  },
  {
    text: "It only used what I’ve really done, so I never felt like I was acting.",
    name: "Tester’s name",
    role: "Project manager",
    photo: "/site/t3.jpg",
    sample: true,
  },
  {
    text: "I practised at midnight before a morning interview and walked in calm.",
    name: "Tester’s name",
    role: "Operations manager",
    photo: "/site/t5.jpg",
    sample: true,
  },
];
const QUESTIONS = [
  [
    "Does Recall make up answers for me?",
    "No. It works from what you’ve told it. If a question falls outside your memory, it suggests an approach and labels it clearly.",
  ],
  [
    "Who can see my stories and recordings?",
    "Only you. Our support team can’t open them, and you can delete one story or everything whenever you like.",
  ],
  [
    "Do I need a Dosinex portfolio?",
    "No. Recall works on its own. If you have a Dosinex page, you can choose which of your CVs to share with Recall.",
  ],
  [
    "Can I use it during an interview?",
    "Your cue words can sit beside the call. Check what your interviewer allows first. Cues are on your screen, so anyone you share it with can see them.",
  ],
] as const;

export default async function LandingPage() {
  // The same for everyone, so a copy can be kept near the visitor (next.config.ts). proxy.ts sends signed-in people home.
  const door = await frontDoor();
  const { DOSINEX_URL } = env();
  const quotes = QUOTES.filter((q) => !q.sample || !door.live);
  return (
    <Frame
      here="/"
      dosinex={DOSINEX_URL}
      passes={door.passes}
      free={door.freePractices}
      invite={door.install}
      desktop={door.desktop}
      top={<Welcome demo={door.demo} />}
    >
      <Facts free={door.freePractices} />
      <Features />
      <CueWords />
      <Steps />
      {quotes.length > 0 && (
        <section className="sec say" aria-label="What people say">
          <Contours />
          <div className="w">
            <div className="sh">
              <h2>What it feels like to be ready</h2>
            </div>
          </div>
          <Quotes quotes={quotes} />
        </section>
      )}
      <Bring dosinex={DOSINEX_URL} connect={door.connect} />
      <Prices
        passes={door.passes}
        selling={door.selling}
        sharing={door.sharing}
        title
        free={door.freePractices}
        video={door.freeVideo}
      />
      <GoodToKnow items={QUESTIONS} />
    </Frame>
  );
}
