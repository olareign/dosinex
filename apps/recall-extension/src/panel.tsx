import "@fontsource-variable/schibsted-grotesk/wght.css";
import "./style.css";
import { BASIS_LABEL } from "@dosinex/recall";
import type { ExtensionCue } from "@dosinex/recall/extension";
import { ArrowLeft, ChevronRight, EyeOff, Info, Radio, RotateCw, Search, WifiOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { endToken, findCues } from "./api";
import { type Cues, useCues, useShortcut, useSite, useStored } from "./hooks";
import { openShortcutPage } from "./shortcut";
import type { SignedIn } from "./sign-in";
import type { Site } from "./site";
import { answerSite, saveLink, setSession } from "./store";
import { Logo, RECALL, Spinner, ThemeButton } from "./ui";

function Panel() {
  const stored = useStored();
  const site = useSite();
  const keys = useShortcut();
  const [notice, setNotice] = useState("");
  const token = stored?.link && Date.parse(stored.link.expiresAt) > Date.now() ? stored.link.token : undefined;
  const cues = useCues(token, () => setNotice("This browser is no longer connected to Recall. Sign in again."));

  if (!stored || !site) return <Loading />;
  if (stored.sharing) return <Covered />;
  return (
    <>
      <header className="top">
        <div className="row">
          <Logo />
          <div className="row">
            {cues.data?.isDemo && token && <span className="chip">Demo</span>}
            <ThemeButton />
          </div>
        </div>
        {token && (
          <button type="button" className="btn soft wide" onClick={() => void setSession({ sharing: true })}>
            <EyeOff size={18} aria-hidden /> Sharing my screen
          </button>
        )}
        <p className="mut small">This panel is visible to others when you share your whole screen or this window.</p>
      </header>
      <LiveCard live={!!stored.live} host={site.kind === "site" ? site.host : null} />
      <main>
        {token ? (
          <Gate site={site} sites={stored.sites ?? {}} keys={keys}>
            <Stories cues={cues} />
          </Gate>
        ) : (
          <SignedOut notice={notice || (stored.link ? "Your sign-in here has ended. Sign in again." : "")} />
        )}
      </main>
      <footer className="foot">
        {keys === "" ? (
          <p className="small">
            No keys open Recall yet.{" "}
            <button type="button" className="link" onClick={() => void openShortcutPage()}>
              Choose a shortcut
            </button>
          </p>
        ) : (
          keys && <p className="mut small">{keys} opens Recall.</p>
        )}
        {token && (
          <button
            type="button"
            className="link small"
            onClick={async () => {
              // Signed out here first, whatever the connection does.
              await saveLink(undefined);
              const r = await endToken(token);
              setNotice(
                r.ok || r.why === "signed-out"
                  ? "You are signed out."
                  : "You are signed out here. Recall could not be told, so also disconnect this browser on your Account page.",
              );
            }}
          >
            Sign out
          </button>
        )}
      </footer>
    </>
  );
}

/** The call itself runs on Recall's page, so it needs no sign-in here. */
function LiveCard({ live, host }: { live: boolean; host: string | null }) {
  return (
    <section className="card live" aria-labelledby="live">
      <h2 id="live">{live ? "Recall is listening" : "Live call"}</h2>
      <p className="mut small wrap">
        {live
          ? "The answers show on the card beside your call. End the call on Recall's page."
          : host
            ? `Recall can hear the call on ${host}, and shows the answers on a see-through card you can move.`
            : "Open Recall on the tab with your call. For a call in another app, Recall asks what to listen to."}
      </p>
      <button type="button" className="btn primary wide" onClick={() => void chrome.runtime.sendMessage("live")}>
        <Radio size={18} aria-hidden /> {live ? "Go to Recall" : "Start a live call"}
      </button>
    </section>
  );
}

const Loading = ({ slow }: { slow?: boolean }) => (
  <div className="stack" role="status">
    <span className="sr">Loading</span>
    <div className="sk" />
    <div className="sk" />
    {slow && <p className="mut">Recall is waking up. This can take a minute.</p>}
  </div>
);

function Covered() {
  // Focus goes to the heading, not the button, so a stray Enter cannot bring the cues back.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <main className="cover">
      <EyeOff size={30} aria-hidden />
      <h1 ref={title} tabIndex={-1}>
        Your cues are closed
      </h1>
      <p className="mut">They stay closed, in every window, until you say you have stopped sharing.</p>
      <button type="button" className="btn" onClick={() => void setSession({ sharing: false })}>
        I have stopped sharing
      </button>
    </main>
  );
}

function SignedOut({ notice }: { notice: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const said = problem || notice;
  return (
    <div className="stack">
      <h1>Your stories, one key away</h1>
      <p className="mut">
        Sign in to see the cue cards you saved in Recall. A Recall page opens, and you choose whether to allow it.
      </p>
      {said && !busy && (
        <p className="note warnn" role="status">
          <Info size={18} aria-hidden /> {said}
        </p>
      )}
      <button
        type="button"
        className="btn primary wide"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setProblem("");
          const r = await chrome.runtime.sendMessage<"sign-in", SignedIn | undefined>("sign-in").catch(() => undefined);
          setBusy(false);
          if (!r?.ok) setProblem(r?.message ?? "That sign-in did not finish. Please try again.");
        }}
      >
        {busy && <Spinner />} {busy ? "Finish in the Recall window" : "Sign in"}
      </button>
    </div>
  );
}

/** Asks once for each site whether notes are allowed. Until it knows the site and the answer, no story is shown. */
function Gate(p: { site: Site; sites: Record<string, "yes" | "no">; keys: string | null; children: React.ReactNode }) {
  // A page that is not a website has nothing to remember an answer by, so it is asked each time the panel opens.
  const [elsewhere, setElsewhere] = useState<"yes" | "no" | null>(null);
  if (p.site.kind === "unknown")
    return (
      <div className="stack">
        <h1>Open Recall on this page</h1>
        <p className="mut">
          Recall cannot see which site this is. Press {p.keys || "the Recall button in the toolbar"}
          {p.keys && " or the Recall button in the toolbar"} here, and it can ask you about notes on this site.
        </p>
      </div>
    );
  const host = p.site.kind === "site" ? p.site.host : null;
  const answer = host ? (Object.hasOwn(p.sites, host) ? p.sites[host] : null) : elsewhere;
  const say = (a: "yes" | "no" | null) => (host ? void answerSite(host, a) : setElsewhere(a));
  const where = host ?? "this page";
  if (!answer)
    return (
      <div className="stack">
        <h1>Does this interview allow notes or AI help?</h1>
        <p className="mut wrap">
          {host ? (
            <>
              You are on <b>{host}</b>. Recall asks once for each site and keeps your answer in this browser only.
            </>
          ) : (
            "Your interview may be in another app. Check its rules first."
          )}
        </p>
        <div className="stack tight">
          <button type="button" className="btn primary wide" onClick={() => say("yes")}>
            Yes, it allows them
          </button>
          <button type="button" className="btn wide" onClick={() => say("no")}>
            No, or I am not sure
          </button>
        </div>
        <p className="mut small">Not in an interview, or only practising? Choose Yes.</p>
      </div>
    );
  if (answer === "no")
    return (
      <div className="stack">
        <h1>Cues are closed here</h1>
        <p className="mut wrap">
          You said the interview on {where} does not allow notes, or that you are not sure. Not sure? Ask the
          interviewer.
        </p>
        <button type="button" className="btn wide" onClick={() => say(null)}>
          Change my answer
        </button>
      </div>
    );
  return (
    <>
      {p.children}
      <p className="mut small wrap allowed">
        Notes allowed on {where}.{" "}
        <button type="button" className="link" onClick={() => say(null)}>
          Change
        </button>
      </p>
    </>
  );
}

function Stories({ cues }: { cues: Cues }) {
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const { data, busy, failure } = cues;
  useEffect(() => {
    if (!busy) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [busy]);

  if (failure && !data)
    return (
      <div className="stack">
        <h1>
          {failure.why === "offline"
            ? "You are offline"
            : failure.why === "paused"
              ? "Switched off for now"
              : "Your cues did not load"}
        </h1>
        <p className="mut" role="alert">
          {failure.why === "offline" ? "Connect to the internet and your cues will load." : failure.message}
        </p>
        <button type="button" className="btn wide" disabled={busy} onClick={cues.reload}>
          {busy ? <Spinner /> : <RotateCw size={17} aria-hidden />} Try again
        </button>
      </div>
    );
  if (!data) return <Loading slow={slow} />;
  if (!data.cues.length)
    return (
      <div className="stack">
        <h1>No cues yet</h1>
        <p className="mut">Make cues from a story in Recall, and they appear here.</p>
        <a
          className="btn primary wide"
          href={`${RECALL}/memory?state=kept&kind=story`}
          target="_blank"
          rel="noreferrer"
        >
          Open my stories in Recall
        </a>
        <button type="button" className="btn wide" disabled={busy} onClick={cues.reload}>
          {busy ? <Spinner /> : <RotateCw size={17} aria-hidden />} Look again
        </button>
      </div>
    );
  const old = failure && (
    <p className="note" role="status">
      <WifiOff size={18} aria-hidden />
      {failure.why === "offline"
        ? "You are offline. These are the cues from when you were last connected."
        : "Recall is not answering. These are the cues it sent last."}
    </p>
  );
  const open = data.cues.find((c) => c.id === openId);
  if (open)
    return (
      <div className="stack">
        {old}
        <Story cue={open} back={() => setOpenId(null)} />
      </div>
    );
  const found = findCues(data.cues, search);
  return (
    <div className="stack">
      {old}
      <div className="search">
        <Search size={18} aria-hidden />
        <input
          className="input"
          type="search"
          aria-label="Search your stories"
          placeholder="Search your stories"
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {found.length ? (
        <ul className="list">
          {found.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  setOpenId(c.id);
                  // Shows at once from what is here; an edit, or being disconnected, catches up in a moment.
                  cues.reload();
                }}
              >
                <span className="wrap">
                  <b>{c.title}</b>
                  {c.question && <span className="mut small two">{c.question}</span>}
                </span>
                <ChevronRight size={18} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="stack tight" role="status">
          <h2>No story matches</h2>
          <p className="mut">Try a shorter word, such as a company or a tool.</p>
          <button type="button" className="btn" onClick={() => setSearch("")}>
            Show all stories
          </button>
        </div>
      )}
      {data.cues.length >= 200 && <p className="mut small">These are your 200 newest. The rest are in Recall.</p>}
    </div>
  );
}

function Story({ cue, back }: { cue: ExtensionCue; back: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [cue.id]);
  return (
    <article className="stack">
      <button type="button" className="btn start" onClick={back}>
        <ArrowLeft size={17} aria-hidden /> All stories
      </button>
      <div className="stack tight">
        <h1 ref={title} tabIndex={-1} className="wrap">
          {cue.title}
        </h1>
        {cue.question && cue.question !== cue.title && <p className="mut wrap">{cue.question}</p>}
        <span className={`chip start ${cue.basis === "none" ? "warnc" : "okc"}`}>{BASIS_LABEL[cue.basis]}</span>
      </div>
      <ol className="cues">
        {cue.cards.map((card, i) => (
          <li key={i}>
            <span className="small">{card.label}</span>
            <strong>{card.words}</strong>
            {card.details.length > 0 && (
              <ul>
                {card.details.map((d, n) => (
                  <li key={n}>{d}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {cue.story && (
        <details>
          <summary>Read the whole story</summary>
          <p className="wrap story">{cue.story}</p>
        </details>
      )}
    </article>
  );
}

createRoot(document.getElementById("root")!).render(<Panel />);
