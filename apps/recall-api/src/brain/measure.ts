import { DEMO_CVS } from "../demo/seed.js";
import { ClaudeBrain } from "./claude-brain.js";

const QUESTIONS = [
  "Tell me about a time something went wrong at work and what you did about it.",
  "You cut order search from nine seconds to under half a second. How exactly did you do that?",
  "Which payment providers have you worked with, and where?",
  "How would you design a system that stops the same payment from being taken twice?",
  "So you're saying the page might show success before the server has confirmed it?",
  "How soon could you start, and how many hours a week could you give?",
];
const SAID =
  "At Copper Lane I also connected Stripe and PayPal to the shop, that was Copper Lane and not Larkfield Pay.";

/**
 * Times the AIs that could answer on a call, with the demo's made-up person, and prints what each wrote. It runs once
 * at start-up when MEASURE_AI is on, because only the server holds the key. Off everywhere otherwise.
 */
export async function measure(apiKey: string): Promise<void> {
  for (const model of ["claude-sonnet-5-6", "claude-sonnet-5-5"]) {
    const by = { model };
    const brain = ClaudeBrain.withKey(apiKey, model);
    const call = {
      kind: "interview" as const,
      title: "Senior backend engineer",
      company: "Harbour Pay",
      about: "Payments team. Node.js, PostgreSQL, Redis.",
      items: [],
      cv: DEMO_CVS[0]!.text,
      by,
      only: true,
    };
    await brain.warm(call).catch(() => undefined);
    for (const text of QUESTIONS) {
      const began = Date.now();
      let first = 0;
      const got = await brain
        .help(
          {
            ...call,
            lines: [
              { who: "me", text: SAID },
              { who: "them", text },
            ],
            asked: false,
          },
          (p) => {
            if (p.say) first ||= Date.now() - began;
          },
        )
        .catch((err: unknown) => (err instanceof Error ? err.message : "failed"));
      console.info(
        `[measure] ${model}, first ${first} ms, all ${Date.now() - began} ms ${JSON.stringify(typeof got === "string" ? got : got && { q: text, from: got.basis, say: got.say, code: got.code?.text })}`,
      );
    }
  }
}
