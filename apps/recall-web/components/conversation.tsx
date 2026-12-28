"use client";

import { type Call, type CallMoment, HELP_BASIS, type Speaker } from "@dosinex/recall";
import { ArrowLeftRight, FileText } from "lucide-react";
import { swapTalk } from "@/lib/actions";
import { woven } from "@/lib/talk";
import { clock } from "@/lib/words";
import { useFeedback } from "./feedback";
import { Said } from "./said";
import { Spinner, useJob } from "./ui";

/** What was said on a call that has ended, as a chat, with what Recall suggested in between. */
export function Conversation({ call }: { call: Call }) {
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const talk = call.talk;
  if (!talk?.lines.length)
    return (
      <p className="mut">
        {talk === null || !talk
          ? "Nothing was kept from this call. Calls from before the conversation was kept have only their remarks."
          : "Nothing was heard on this call."}
      </p>
    );
  const other = call.sample || call.kind === "interview" ? "Interviewer" : "Other side";
  const names: Record<Speaker, string> = { them: other, me: "You", room: "Someone" };
  const sides = talk.lines.some((l) => l.who !== "room");
  return (
    <section className="stack" aria-label="What was said">
      <div className="wholetalk">
        {woven(talk, call.moments, call.createdAt).map((e, i) =>
          "moment" in e ? (
            <Suggested key={e.moment.id} m={e.moment} />
          ) : (
            <div key={i} className={`saidby ${e.line.who}`}>
              <small className="mut">
                {names[e.line.who]}
                {e.line.at !== undefined && `, ${clock(e.line.at)}`}
              </small>
              <p className="wrap">{e.line.text}</p>
            </div>
          ),
        )}
      </div>
      <div className="row">
        <p className="mut small">Only you can see this. It is kept until you delete the call.</p>
        {sides && (
          <button
            type="button"
            className="btn icon"
            aria-label="Swap who said what"
            data-tip="Swap who said what"
            data-side="left"
            disabled={busy}
            onClick={() =>
              run(
                () => swapTalk(call.id, !talk.swapped),
                () => toast("Sides swapped"),
              )
            }
          >
            {busy ? <Spinner /> : <ArrowLeftRight size={18} aria-hidden />}
          </button>
        )}
      </div>
    </section>
  );
}
function Suggested({ m }: { m: CallMoment }) {
  const own = m.basis === "memory" || m.basis === "cv";
  return (
    <div className="gave">
      <div className="row">
        <h3>What Recall suggested</h3>
        <p className="cs-from" data-own={own || undefined}>
          {own && <FileText size={15} aria-hidden />} <span>{HELP_BASIS[m.basis]}</span>
        </p>
      </div>
      {m.basis === "screen" && <p className="mut wrap">{m.question}</p>}
      {m.points.length > 0 && !m.say && <p className="mut wrap">{m.points.join(". ")}</p>}
      {m.say && (
        <div className="said mut wrap">
          <Said say={m.say} />
        </div>
      )}
      {m.code && (
        <pre tabIndex={0} aria-label={`Code in ${m.code.language}`}>
          <code>{m.code.text}</code>
        </pre>
      )}
    </div>
  );
}
