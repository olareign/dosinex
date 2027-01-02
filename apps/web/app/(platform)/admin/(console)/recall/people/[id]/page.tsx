import { passName, passTier, sayTime } from "@dosinex/recall";
import { LIMIT_KEYS, LIMIT_LABEL, PersonId } from "@dosinex/recall/admin";
import { can } from "@dosinex/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/ActionButton";
import { count, dollars, storage } from "@/components/admin/recall/figures";
import { GivePass } from "@/components/admin/recall/GivePass";
import { PersonTag, RecallAway, TierTag } from "@/components/admin/recall/parts";
import { LocalTime } from "@/components/cms/LocalTime";
import {
  endRecallPassAction,
  recallAccessAction,
  recallClearVideosAction,
  recallRefillAction,
  recallSignOutAction,
} from "@/app/(platform)/admin/recall-actions";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

export default async function RecallPerson({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin("recall.open");
  const id = PersonId.safeParse((await params).id);
  if (!id.success) notFound();
  const gives = can(admin.role, "recall.access");
  const [answer, plans] = await Promise.all([
    fromRecall(recallAdmin(admin).person(id.data)),
    gives ? fromRecall(recallAdmin(admin).settings()) : null,
  ]);
  const back = (
    <Link href="/admin/recall/people" className="ad-back">
      <ArrowLeft size={15} aria-hidden="true" /> People
    </Link>
  );
  if ("problem" in answer) {
    if (answer.problem.status === 404) notFound();
    return (
      <>
        {back}
        <RecallAway problem={answer.problem} retry={`/admin/recall/people/${id.data}`} />
      </>
    );
  }
  const p = answer.data;
  const name = p.name || p.email;
  const inside = p.status !== "removed";
  return (
    <>
      {back}
      <header className="ad-head ad-head--row">
        <div>
          <h1>{name}</h1>
          {p.name && <p>{p.email}</p>}
        </div>
        <div className="ad-badges">
          {p.tier && <TierTag tier={p.tier} />}
          <PersonTag status={p.status} />
        </div>
      </header>
      {p.sortingFailed && (
        <p className="adr-alert" role="status">
          <b>Their memory could not be sorted.</b> Ask them to paste it again. Nothing they saved is lost.
        </p>
      )}
      <div className="ad-grid">
        <section className="ad-card" aria-labelledby="r-acct">
          <h2 id="r-acct">Account</h2>
          <dl className="ad-facts">
            <div>
              <dt>Added</dt>
              <dd>
                <LocalTime iso={p.addedAt} format="date" />
              </dd>
            </div>
            <div>
              <dt>Last used</dt>
              <dd>{p.lastSeenAt ? <LocalTime iso={p.lastSeenAt} format="datetime" /> : "Not yet"}</dd>
            </div>
            {can(admin.role, "recall.usage") && (
              <div>
                <dt>Claude cost this month</dt>
                <dd>{dollars(p.costThisMonth)}</dd>
              </div>
            )}
          </dl>
        </section>
        <section className="ad-card" aria-labelledby="r-pass">
          <h2 id="r-pass">Pass</h2>
          {p.passes?.map((x, i) => (
            <div className={i ? "ad-block" : "ad-block adr-first"} key={x.id}>
              <h3>{x.given ? `${passTier(x.days) ?? "Old"} pass, given by an admin` : passName(x.days)}</h3>
              <p className="ad-hint">
                Ends <LocalTime iso={x.endsAt} format="datetime" />. {sayTime(x.usedSeconds)} of{" "}
                {sayTime(x.liveSeconds)} live time and {x.practicesUsed} of {x.practices} practices used.
                {typeof x.screenshots === "number" &&
                  ` ${x.screenshotsUsed ?? 0} of ${x.screenshots} free screenshots used.`}
              </p>
              {x.note && <p className="ad-hint">Why: {x.note}</p>}
              {x.given && gives && (
                <div className="ad-inline">
                  <ActionButton
                    label="End this pass"
                    pendingLabel="Ending…"
                    danger
                    action={endRecallPassAction}
                    args={[p.id, x.id]}
                    confirm={{
                      title: `End ${name}’s pass now?`,
                      body: "The hours and practices left on it are gone, and anyone they share it with loses it too. A call that is on now runs to its end.",
                      confirmLabel: "End the pass",
                    }}
                  />
                </div>
              )}
            </div>
          ))}
          {!p.passes?.length && <p className="ad-hint">No pass now.</p>}
          {gives && p.passes && inside && (
            <div className={p.passes.length ? "ad-block" : undefined}>
              {p.joined ? (
                <div className="ad-inline">
                  <GivePass
                    id={p.id}
                    name={name}
                    has={p.passes.length > 0}
                    like={plans && "data" in plans ? plans.data.settings.passes : []}
                  />
                </div>
              ) : (
                <p className="ad-hint">They have to open Recall once before you can give them a pass.</p>
              )}
              {plans && "data" in plans && !plans.data.settings.features.passes && (
                <p className="ad-hint">Passes are not on sale now, so hours are not counted for anyone.</p>
              )}
            </div>
          )}
        </section>
        <section className="ad-card" aria-labelledby="r-act">
          <h2 id="r-act">Activity</h2>
          <ul className="ad-counts">
            {[
              [p.memoryItems, "Memory items"],
              [p.savedCvs ?? 0, "CVs uploaded"],
              [p.practicesThisWeek, "Practices this week"],
              [p.cueCards, "Cue cards"],
              [p.onlineVideos.count, "Videos kept online"],
              [p.videoDownloads ?? 0, "Videos downloaded"],
            ].map(([n, label]) => (
              <li key={label}>
                <div>
                  <b>{count(Number(n))}</b>
                  <span>{label}</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="ad-hint">You see counts only. What they wrote and said stays private to them.</p>
          {p.onlineVideos.count > 0 && (
            <div className="ad-block">
              <h3>Online videos</h3>
              <p className="ad-hint">
                They use {storage(p.onlineVideos.bytes)}. Nobody but {name} can watch them.
              </p>
              {can(admin.role, "recall.access") && (
                <div className="ad-inline">
                  <ActionButton
                    label="Delete online videos"
                    pendingLabel="Deleting…"
                    danger
                    action={recallClearVideosAction}
                    args={[p.id]}
                    confirm={{
                      title: `Delete ${name}’s online videos?`,
                      body: `${count(p.onlineVideos.count)} ${p.onlineVideos.count === 1 ? "video is" : "videos are"} deleted for good and cannot be brought back. Copies on their own devices stay.`,
                      confirmLabel: "Delete videos",
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </section>
        <section className="ad-card" aria-labelledby="r-today">
          <h2 id="r-today">Used today</h2>
          <ul className="ad-allow">
            {LIMIT_KEYS.map((k) => (
              <li key={k}>
                <span>{LIMIT_LABEL[k]}</span>
                <span>
                  <b>{p.usedToday[k]}</b> <small>of {p.limits[k]}</small>
                </span>
              </li>
            ))}
          </ul>
          <div className="ad-inline">
            <ActionButton
              label="Give today’s amount back"
              pendingLabel="Giving it back…"
              action={recallRefillAction}
              args={[p.id]}
              confirm={{
                title: "Give today’s amount back?",
                body: `${name} starts again from 0 for today.`,
                confirmLabel: "Give it back",
              }}
            />
          </div>
        </section>
        <section className="ad-card" aria-labelledby="r-access">
          <h2 id="r-access">Access</h2>
          <div className="ad-block adr-first">
            <h3>Sign out everywhere</h3>
            <p className="ad-hint">Ends Recall on all their devices. They can sign in again.</p>
            <div className="ad-inline">
              <ActionButton
                label="Sign out"
                pendingLabel="Signing out…"
                action={recallSignOutAction}
                args={[p.id]}
                confirm={{
                  title: `Sign ${name} out?`,
                  body: "Recall ends on all their devices. They can sign in again.",
                  confirmLabel: "Sign out",
                }}
              />
            </div>
          </div>
          {can(admin.role, "recall.access") && (
            <div className="ad-block">
              <h3>{inside ? "Remove access" : "Give access back"}</h3>
              <p className="ad-hint">
                {inside
                  ? "They can’t open Recall any more. What they saved is kept, in case you let them back in."
                  : "They can open Recall again, with everything they saved."}
              </p>
              <div className="ad-inline">
                <ActionButton
                  label={inside ? "Remove access" : "Give access"}
                  pendingLabel="Saving…"
                  danger={inside}
                  action={recallAccessAction}
                  args={[p.id, inside ? "removed" : "free"]}
                  confirm={
                    inside
                      ? {
                          title: `Remove ${name}’s access?`,
                          body: "They are signed out and can’t open Recall. What they saved is kept.",
                          confirmLabel: "Remove access",
                        }
                      : {
                          title: `Give ${name} access?`,
                          body: "They can open Recall straight away.",
                          confirmLabel: "Give access",
                        }
                  }
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
