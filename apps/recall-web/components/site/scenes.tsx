import { CAREER_PROMPT } from "@dosinex/recall";
import Image from "next/image";
import Link from "next/link";
import { DemoButton } from "@/components/demo-button";
import { Ripples, Waves } from "./art";
import { CopyPrompt } from "./copy-prompt";
import { Ico, Mark, Pic } from "./pic";

/* The parts of the landing page, top to bottom. The people and stories in the pictures are made up. */

export const Welcome = ({ demo }: { demo: boolean }) => (
  <>
    <div className="w hh">
      <span className="pill">
        <Ico name="shield-checkmark-48" />
        Your stories stay private
      </span>
      <h1>Be ready for every interview question</h1>
      <p className="m">
        Recall remembers what you’ve done at work, helps you practise saying it, and reminds you of it during the real
        call.
      </p>
      <div className="go">
        <Link className="b p" href="/sign-up">
          Start free
        </Link>
        {demo && <DemoButton className="b" />}
      </div>
    </div>
    <Stage />
  </>
);

const Stage = () => (
  <div className="w" style={{ maxWidth: "1264px" }}>
    <div
      className="st"
      style={{ position: "relative" }}
      role="img"
      aria-label="Recall on a laptop and phones: a practice question with the camera on, cue words, and feedback"
    >
      <div className="ph pl">
        <span className="t">From your memory</span>
        <h3>The clinic app launch</h3>
        <div className="cu">
          Three weeks behind<small>What went wrong</small>
        </div>
        <div className="cu on">
          Cut two features<small>What you did</small>
        </div>
        <div className="cu">
          Told the client why<small>How you handled it</small>
        </div>
        <div className="cu">
          Opened on time<small>The result</small>
        </div>
        <div className="cu">
          <small>If they ask for more</small>What would you change?
        </div>
      </div>
      <div className="ph pr">
        <span className="t ok">Keep doing</span>
        <h3>You said what you did</h3>
        <div className="cu">
          <small>Your answer</small>1 min 24 sec
        </div>
        <div className="cu on">
          <small>Change one thing</small>Say the result sooner
        </div>
        <div className="cu">
          <small>You left out</small>The missed appointments fell
        </div>
        <div className="cu">
          <small>Next question</small>A time you disagreed
        </div>
      </div>
      <div className="win">
        <div className="wh">
          <Mark />
          <span className="t">Practice</span>
          <span className="t n">Product designer</span>
        </div>
        <div className="wb">
          <div className="cam">
            <Image
              src="/site/hero.jpg"
              alt=""
              style={{ objectPosition: "50% 12%" }}
              width={1100}
              height={1381}
              sizes="(max-width: 980px) 100vw, 50vw"
            />
            <span className="gl" style={{ left: "12px", top: "12px" }}>
              <i></i>Listening, 0:48
            </span>
            <span className="gl" style={{ left: "12px", right: "12px", top: "318px", fontSize: "16px" }}>
              Tell me about a time a project went wrong.
            </span>
          </div>
          <div className="ql">
            <b>Questions</b>
            <ul>
              <li className="d">
                <span>
                  <svg className="i" viewBox="0 0 24 24">
                    <path d="M5 12.500l4.500 4.500L19 7.500" />
                  </svg>
                </span>
                Tell me about yourself
              </li>
              <li className="o">
                <span>2</span>A time a project went wrong
              </li>
              <li>
                <span>3</span>How do you handle disagreement?
              </li>
              <li>
                <span>4</span>Your biggest achievement
              </li>
              <li>
                <span>5</span>Why this job?
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="fc f3">
        <Ico name="mic-48" size="tile" />
        Say it out loud
      </div>
      <div className="fc f4">
        <Ico name="star-48" size="tile" />
        Save your best
      </div>
      <div className="fc f1">
        <span className="m">Story found</span>
        <b>The clinic app launch</b>
        <span className="t" style={{ marginTop: "9px" }}>
          From your memory
        </span>
      </div>
      <div className="fc f2">
        <div className="ring">
          <span>3 of 4</span>
        </div>
        <div>
          <b>Nearly there</b>
          <span className="m">One part left out</span>
        </div>
      </div>
    </div>
  </div>
);

export const Features = () => (
  <section className="sec" id="features">
    <div className="w">
      <div className="sc">
        <div>
          <h2>It starts from what you’ve really done</h2>
          <p className="m lead">
            Add your CV and what your AI app remembers about your work. You check every item before it’s kept.
          </p>
        </div>
        <div className="sg">
          <Ripples />
          <div className="cd mi">
            <span className="lo">
              <Pic src="/site/apps/claude-color.svg" alt="" />
            </span>
            <span>
              <b>The clinic app launch</b>
              <small>Story, from Claude</small>
            </span>
            <span className="t ok">Kept</span>
          </div>
          <div className="cd mi">
            <Ico name="document-text-48" size="tile" />
            <span>
              <b>User research</b>
              <small>Skill, from your CV</small>
            </span>
            <span className="t ok">Kept</span>
          </div>
          <div className="cd mi">
            <Ico name="warning-48" size="tile" />
            <span>
              <b>Led a team of nine</b>
              <small>Your CV says eight</small>
            </span>
            <span className="t">Check this</span>
          </div>
        </div>
      </div>
      <div className="sc r">
        <div className="sg ph0">
          <Image
            src="/site/record.jpg"
            alt="A man recording an introduction video"
            width={1100}
            height={1960}
            sizes="(max-width: 980px) 100vw, 50vw"
          />
          <div className="scr">
            I’m a product designer. <b>I spent four years making clinic booking simpler.</b>
          </div>
          <span className="gl" style={{ left: "24px", bottom: "24px" }}>
            <i></i>Recording
          </span>
          <span className="gl" style={{ right: "24px", bottom: "24px" }}>
            1:12 left
          </span>
        </div>
        <div>
          <h2>Record a video without losing your place</h2>
          <p className="m lead">Your script sits by the camera, follows your voice and keeps the time.</p>
          <p className="m">The video stays on your device until you download it or share it.</p>
        </div>
      </div>
    </div>
  </section>
);

export const CueWords = () => (
  <section className="sec night">
    <Waves />
    <div className="w">
      <div className="sh">
        <h2>Asked a question? Your own story comes back</h2>
        <p className="m">
          On a live call, Recall listens for the question and shows a few words from your own work. Afterwards it tells
          you what went well and what to work on.
        </p>
      </div>
      <div className="fan">
        <div>
          <Ico name="clock-alarm-48" size="big" />
          <span>Three weeks behind</span>
          <small>What went wrong</small>
        </div>
        <div>
          <Ico name="wrench-screwdriver-32" size="big" />
          <span>Cut two features</span>
          <small>What you did</small>
        </div>
        <div>
          <Ico name="chat-48" size="big" />
          <span>Told the client why</span>
          <small>How you handled it</small>
        </div>
        <div>
          <Ico name="trophy-48" size="big" />
          <span>Opened on time</span>
          <small>The result</small>
        </div>
      </div>
      <div className="duo">
        <div>
          <div className="fb">
            <div className="ring">
              <span>4 of 4</span>
            </div>
            <div>
              <b style={{ fontWeight: "600", fontSize: "20px" }}>Second try</b>
              <br />
              <span className="m">You covered every part</span>
            </div>
          </div>
          <div>
            <h3>Feedback you can use</h3>
            <p className="m">What to keep, and the one thing to change next.</p>
          </div>
        </div>
        <div>
          <div className="keys">
            <kbd>Alt</kbd>
            <kbd>X</kbd>
            <span className="t">On a computer</span>
          </div>
          <div>
            <h3>One shortcut away</h3>
            <p className="m">With the desktop app, start a call from any app. Your answers show on a card above it.</p>
          </div>
        </div>
      </div>
    </div>
  </section>
);

export const Steps = () => (
  <section className="sec" id="how">
    <div className="w">
      <div className="sh">
        <h2>Three steps to a better answer</h2>
      </div>
      <div className="way">
        <svg
          viewBox="0 0 1100 1500"
          preserveAspectRatio="none"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.500"
          strokeDasharray="2 13"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path
            vectorEffect="non-scaling-stroke"
            strokeOpacity=".7"
            d="M550 60C606 190 494 330 550 480S494 800 550 940S606 1290 550 1440"
          />
        </svg>
        <div className="wy">
          <Image
            src="/site/memory.jpg"
            alt="A man working at his laptop with headphones on"
            width={1500}
            height={844}
            sizes="(max-width: 980px) 100vw, 50vw"
          />
          <div>
            <span className="n">1</span>
            <h3>Add your history</h3>
            <p className="m">Bring a CV from Dosinex, upload one, or paste what your AI app knows.</p>
          </div>
        </div>
        <div className="wy">
          <Image
            src="/site/desk.jpg"
            alt="A woman smiling at her laptop during a call"
            style={{ objectPosition: "50% 24%" }}
            width={1600}
            height={900}
            sizes="(max-width: 980px) 100vw, 50vw"
          />
          <div>
            <span className="n">2</span>
            <h3>Practise out loud</h3>
            <p className="m">Answer questions for the job you want, then try again with one clear change.</p>
          </div>
        </div>
        <div className="wy">
          <Image
            src="/site/wave.jpg"
            alt="A man waving on a video call"
            style={{ objectPosition: "50% 40%" }}
            width={1100}
            height={732}
            sizes="(max-width: 980px) 100vw, 50vw"
          />
          <div>
            <span className="n">3</span>
            <h3>Take your cues with you</h3>
            <p className="m">Open your cue words beside the call. Check that your interviewer allows notes.</p>
          </div>
        </div>
      </div>
    </div>
  </section>
);

export const Bring = ({ dosinex, connect }: { dosinex: string; connect: boolean }) => (
  <section className="sec">
    <div className="w">
      <div className="sc">
        <div>
          <h2>Bring what your AI app already knows</h2>
          <p className="m lead">
            Copy our prompt into the AI app you use and paste the answer back. It works on free plans too.
          </p>
          <div className="btns">
            <CopyPrompt prompt={CAREER_PROMPT} />
          </div>
        </div>
        <div className="orb">
          <svg
            className="art"
            viewBox="0 0 560 560"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.500"
            aria-hidden="true"
          >
            <circle cx="280" cy="280" r="130" strokeOpacity=".4" />
            <g className="spin">
              <circle cx="280" cy="280" r="205" strokeOpacity=".35" strokeDasharray="4 12" />
            </g>
            <circle cx="280" cy="280" r="272" strokeOpacity=".18" />
            <circle cx="280" cy="280" r="130" fill="currentColor" stroke="none" opacity=".07" />
          </svg>
          <div className="mid">
            <Mark />
          </div>
          <div className="or" style={{ left: "2%", top: "15%" }}>
            <span className="lo">
              <Pic src="/site/apps/claude-color.svg" alt="" />
            </span>
            <span>
              Claude<small>Copy and paste</small>
            </span>
          </div>
          <div className="or" style={{ right: "0", top: "27%" }}>
            <span className="lo">
              <Pic src="/site/apps/openai.svg" alt="" />
            </span>
            <span>
              ChatGPT<small>Copy and paste</small>
            </span>
          </div>
          <div className="or" style={{ left: "0", bottom: "22%" }}>
            <span className="lo">
              <Pic src="/site/apps/codex-color.svg" alt="" />
            </span>
            <span>
              Codex<small>Copy and paste</small>
            </span>
          </div>
          <div className="or" style={{ right: "4%", bottom: "9%" }}>
            <span className="lo">
              <Ico name="link-32" />
            </span>
            <span>
              Direct connection<small>{connect ? "Set it up in Account" : "Not available yet"}</small>
            </span>
          </div>
        </div>
      </div>
      <div className="sc r">
        <div className="cvs">
          <div className="cvp">
            <b>Design lead</b>
            <i></i>
            <i style={{ width: "80%" }}></i>
            <i style={{ width: "60%" }}></i>
            <i></i>
            <i style={{ width: "70%" }}></i>
            <span className="t n">Not shared</span>
          </div>
          <div className="cvp">
            <b>Product designer</b>
            <i></i>
            <i style={{ width: "70%" }}></i>
            <i></i>
            <i style={{ width: "85%" }}></i>
            <i style={{ width: "50%" }}></i>
            <span className="t ok">Shared</span>
          </div>
          <div className="cvp">
            <b>Main CV</b>
            <span className="m">The one on your page</span>
            <i></i>
            <i style={{ width: "85%" }}></i>
            <i></i>
            <i style={{ width: "65%" }}></i>
            <i style={{ width: "90%" }}></i>
            <i style={{ width: "55%" }}></i>
            <span className="t ok">Shared</span>
          </div>
        </div>
        <div>
          <h2>Already on Dosinex? Bring your CV</h2>
          <p className="m lead">
            Choose your main CV, a version you made for one job, or both. Practice then starts with that job already
            filled in.
          </p>
          <div className="btns">
            <Link className="b p" href="/sign-in">
              Get my CV
            </Link>
            <a className="b" href={dosinex}>
              Make a page first
            </a>
          </div>
        </div>
      </div>
    </div>
  </section>
);
