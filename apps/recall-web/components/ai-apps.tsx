"use client";

import type { Connection, Connections } from "@dosinex/recall";
import { Copy, ExternalLink, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { removeConnection } from "@/lib/actions";
import { useFeedback } from "./feedback";
import { Day, Segments, Spinner, useJob } from "./ui";

const APPS = ["Claude", "ChatGPT", "Codex"] as const;

/** The AI apps that may send history here: which are connected, how to remove one, and how to add one. */
export function AiApps({ open, address, connections, isDemo }: Connections & { isDemo: boolean }) {
  return (
    <section className="card stack" aria-labelledby="apps">
      <h2 id="apps">AI apps</h2>
      <p className="mut">
        {open
          ? "A connected app can send career history here for you to check. It cannot read what you have saved."
          : "For now, copy the prompt into your AI app and paste its answer into Recall."}
      </p>
      {connections.length > 0 && (
        <ul className="rows" aria-label="Connected apps">
          {connections.map((c) => (
            <Connected key={c.id} app={c} />
          ))}
        </ul>
      )}
      {open && connections.length > 0 && <GetHistory connections={connections} isDemo={isDemo} />}
      {open ? (
        <Guide address={address} isDemo={isDemo} />
      ) : (
        <>
          <ul className="rows" aria-label="Apps you can connect">
            {APPS.map((a) => (
              <li key={a} className="row">
                <h3>{a}</h3>
                <span className="chip plain">Not available yet</span>
              </li>
            ))}
          </ul>
          <Link className="btn" href="/memory/add" style={{ justifySelf: "start" }}>
            Copy the prompt
          </Link>
        </>
      )}
    </section>
  );
}

/** Where each app opens a new chat with the words already typed in. The person still sends them. */
const CHAT: Record<string, string> = { Claude: "https://claude.ai/new?q=", ChatGPT: "https://chatgpt.com/?q=" };
const ASK = "Send my career history to Recall.";
const ASK_AGAIN = "Update my career history in Recall. Send what is new or has changed, using Recall's guide.";

/** One press to have an app send history. Only the app can start it: Recall cannot reach into anybody's chats. */
export function GetHistory({ connections, isDemo }: { connections: Connection[]; isDemo: boolean }) {
  const router = useRouter();
  const { toast } = useFeedback();
  const waiting = connections.some((c) => c.sent?.state === "sorting");
  useEffect(() => {
    // Back from the app, or still sorting: say what has arrived without a reload.
    const look = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", look);
    const t = waiting ? setInterval(look, 4000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", look);
      clearInterval(t);
    };
  }, [router, waiting]);
  // Two connections of one app would give two buttons that do the same.
  const apps = connections.filter((c, i) => connections.findIndex((o) => o.name === c.name) === i);
  return (
    <div className="stack tight">
      <div className="btns same">
        {apps.map((c) => {
          const words = c.sent ? ASK_AGAIN : ASK;
          const text = c.sent ? `Update my history from ${c.name}` : `Get my history from ${c.name}`;
          const chat = CHAT[c.name];
          return chat && !isDemo ? (
            <a
              key={c.id}
              className="btn primary"
              href={chat + encodeURIComponent(words)}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={17} aria-hidden /> {text}
            </a>
          ) : (
            <button
              key={c.id}
              type="button"
              className="btn primary"
              disabled={isDemo}
              onClick={() =>
                void navigator.clipboard.writeText(words).then(
                  () => toast(`Copied. Paste it into ${c.name}.`),
                  () => toast(`In ${c.name}, write: ${words}`),
                )
              }
            >
              <Copy size={17} aria-hidden /> {text}
            </button>
          );
        })}
      </div>
      <p className="mut small">
        {isDemo
          ? "With your own account, this opens the app with the message already written."
          : "The message is written for you. Send it, and what arrives shows here for you to check."}
      </p>
    </div>
  );
}

const Sent = ({ sent }: { sent: NonNullable<Connection["sent"]> }) =>
  sent.state === "sorting" ? (
    <p role="status">Your history arrived. Recall is sorting it now.</p>
  ) : sent.state === "failed" ? (
    <p role="status">What it sent could not be sorted. Ask it to send your history again.</p>
  ) : (
    <p role="status">
      It sent {sent.items} {sent.items === 1 ? "item" : "items"}, <Day at={sent.at} />.{" "}
      <Link className="link" href="/memory?state=waiting">
        Check them
      </Link>
    </p>
  );

function Connected({ app }: { app: Connection }) {
  const { busy, run } = useJob();
  const { confirm, toast } = useFeedback();
  return (
    <li className="row">
      <div>
        <h3 className="wrap">{app.name}</h3>
        <p className="mut small">
          Connected <Day at={app.createdAt} />.{" "}
          {app.lastUsedAt ? (
            <>
              Last used <Day at={app.lastUsedAt} />
            </>
          ) : (
            "Not used yet"
          )}
        </p>
        {app.sent && <Sent sent={app.sent} />}
      </div>
      <button
        type="button"
        className="btn"
        aria-label={`Remove ${app.name}`}
        disabled={busy}
        onClick={async () => {
          if (
            await confirm({
              title: `Remove ${app.name}?`,
              body: "It can no longer send anything here. What it already sent stays in your memory. You can connect it again.",
              yes: "Remove it",
              danger: true,
            })
          )
            run(
              () => removeConnection(app.id),
              () => toast(`${app.name} is removed`),
            );
        }}
      >
        {busy ? <Spinner /> : <Trash2 size={17} aria-hidden />} Remove
      </button>
    </li>
  );
}

function Guide({ address, isDemo }: { address: string | null; isDemo: boolean }) {
  const [app, setApp] = useState<(typeof APPS)[number]>("Claude");
  const url = address ?? "your-address";
  return (
    <div className="stack">
      <h3>Connect an app</h3>
      {isDemo && (
        <p className="note">The demo cannot be connected. With your own account, your Recall address shows here.</p>
      )}
      <Segments label="Which app?" value={app} options={APPS.map((a) => [a, a] as const)} onChange={setApp} />
      {app === "Claude" && (
        <>
          <ol className="how">
            <li>In Claude, open Customize, then Connectors.</li>
            <li>Choose Add, then Add custom connector.</li>
            <li>
              Paste this address, choose Continue, then Add. <Copyable text={url} what="address" off={isDemo} />
            </li>
            <li>Choose Connect. Recall opens and asks you to allow it.</li>
            <li>Come back here and press Get my history from Claude.</li>
          </ol>
          <p className="mut small">
            On a Team or Enterprise plan, an owner adds it first. In Claude Code, use this command, then type /mcp to
            sign in. <Copyable text={`claude mcp add --transport http recall ${url}`} what="command" off={isDemo} />
          </p>
        </>
      )}
      {app === "ChatGPT" && (
        <>
          <ul className="rows">
            <li className="row">
              <span>Business, Enterprise and Edu</span>
              <span className="chip okc">Your admin adds it</span>
            </li>
            <li className="row">
              <span>Other plans</span>
              <span className="chip plain">Not available yet</span>
            </li>
          </ul>
          <p className="mut">
            Send your workspace admin this address. They add it to ChatGPT on the web as a custom app. Then connect it
            from your own ChatGPT settings, and Recall asks you to allow it.
          </p>
          <Copyable text={url} what="address" off={isDemo} />
          <p className="mut small">
            On any other plan,{" "}
            <Link className="link" href="/memory/add">
              copy the prompt
            </Link>{" "}
            instead.
          </p>
        </>
      )}
      {app === "Codex" && (
        <ol className="how">
          <li>
            Open a terminal and add Recall.{" "}
            <Copyable text={`codex mcp add recall --url ${url}`} what="command" off={isDemo} />
          </li>
          <li>
            Sign in. Recall opens and asks you to allow it.{" "}
            <Copyable text="codex mcp login recall" what="command" off={isDemo} />
          </li>
          <li>In Codex, write: Send my career history to Recall.</li>
        </ol>
      )}
    </div>
  );
}

function Copyable({ text, what, off }: { text: string; what: "address" | "command"; off: boolean }) {
  const { toast } = useFeedback();
  return (
    <span className="copyable">
      <code>{text}</code>
      <button
        type="button"
        className="btn"
        disabled={off}
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => toast(what === "address" ? "Address copied" : "Command copied"),
            () => toast("Your browser did not allow copying. Select the words and copy them.", true),
          )
        }
      >
        <Copy size={17} aria-hidden /> Copy the {what}
      </button>
    </span>
  );
}
