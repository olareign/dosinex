import { SHARE_TOKEN, type ShareInvite } from "@dosinex/recall";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AcceptHours } from "@/components/accept-hours";
import { Ring } from "@/components/ring";
import { Day } from "@/components/ui";
import { api } from "@/lib/api";
import "@/components/share-hours.css";
import { env } from "@/lib/env";
import { currentPerson } from "@/lib/session";

// The address is the invitation itself: keep it out of Referer headers and search results.
export const metadata: Metadata = {
  title: "Hours shared with you",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

/** Why a link did not work right after signing in. Only words written here are ever shown. */
const WHY: Record<string, string> = {
  OWN: "This is your own link. Send it to the person you want to share with.",
  ALREADY: "This person already shares hours with you. Ask them to raise yours instead.",
  FULL_ACCESS: "You already have full access to Recall, so you do not need these hours.",
};

export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ no?: string | string[] }>;
}) {
  const { token } = await params;
  const { no } = await searchParams;
  const invite = SHARE_TOKEN.test(token)
    ? await api<ShareInvite>("/v1/hours/look", { method: "POST", body: { token } })
    : ({ state: "gone" } as const);
  const person = await currentPerson();
  const me = person && !person.isDemo ? person : null;
  return (
    <main className="invite">
      <section className="ticket" aria-labelledby="ticket">
        {invite.state === "open" ? (
          <>
            <div className="tstub">
              <Image src="/brand/recall-dark.svg" alt="Dosinex Recall" width={75} height={33} unoptimized priority />
              <h1 id="ticket" className="wrap">
                {invite.by} shared a Recall pass with you
              </h1>
              <Ring total={1} arcs={[{ value: 1, colour: "#c4b6ff" }]}>
                <b>{invite.hours}</b>
                <span>live {invite.hours === 1 ? "hour" : "hours"}</span>
              </Ring>
              <p>Help beside you on interviews and calls, from your own stories. Already paid for.</p>
            </div>
            <div className="ttear">
              <dl>
                <div>
                  <dt>Use it before</dt>
                  <dd>
                    <Day at={invite.endsAt} />
                  </dd>
                </div>
                <div>
                  <dt>{invite.by} sees</dt>
                  <dd>Hours used only</dd>
                </div>
              </dl>
              {invite.demo ? (
                <p className="note">This link is from the demo, so it holds no real hours.</p>
              ) : (
                <AcceptHours
                  token={token}
                  hours={invite.hours}
                  dosinex={env().DOSINEX_URL.replace(/\/$/, "")}
                  me={me && { name: me.name, email: me.email }}
                  why={typeof no === "string" ? WHY[no] : undefined}
                />
              )}
            </div>
          </>
        ) : (
          <>
            <div className="tstub">
              <Image src="/brand/recall-dark.svg" alt="Dosinex Recall" width={75} height={33} unoptimized priority />
              <h1 id="ticket">
                {invite.state === "used" ? "This link was already used" : "This link does not work any more"}
              </h1>
              <p>
                {invite.state === "used"
                  ? "Each link is for one person. If that was you, your hours are on My pass."
                  : "Links last 48 hours. Ask the person who sent it for a new one."}
              </p>
            </div>
            <div className="ttear">
              <Link className="btn primary" href={me ? "/plan" : "/sign-in"}>
                {me ? "Open My pass" : "Sign in"}
              </Link>
              <Link className="btn" href="/">
                See what Recall does
              </Link>
            </div>
          </>
        )}
      </section>
      {invite.state === "open" && <p className="small">This link is for one person and works once.</p>}
    </main>
  );
}
