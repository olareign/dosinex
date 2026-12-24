import { AI_TASK_LABEL, AI_TASKS } from "@dosinex/recall/admin";
import { can } from "@dosinex/shared";
import Link from "next/link";
import { Avatar } from "@/components/admin/Avatar";
import { BarChart } from "@/components/admin/recall/BarChart";
import { capUse, count, dollars, RANGE_LABEL, storage, sum } from "@/components/admin/recall/figures";
import { Change, Head, Kpis, Panel, RangeSwitch, RecallAway } from "@/components/admin/recall/parts";
import { recallRange, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

const HERE = "/admin/recall/usage";

export default async function RecallUsage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin("recall.usage");
  const range = recallRange(await searchParams);
  const answer = await fromRecall(recallAdmin(admin).summary(range));
  const head = (
    <Head title="Usage & cost" note="How much Recall is used, and what Claude charges for it.">
      <RangeSwitch path={HERE} range={range} />
    </Head>
  );
  if ("problem" in answer)
    return (
      <>
        {head}
        <RecallAway problem={answer.problem} retry={`${HERE}?days=${range}`} />
      </>
    );
  const s = answer.data;
  const opens = can(admin.role, "recall.open");
  const cost = sum(s.cost.byDay);
  const answers = sum(s.answers.byDay);
  const cap = capUse(s.month.cost, s.month.cap);
  const last = <span className="ad-muted">Last {RANGE_LABEL[range]}</span>;
  const most = Math.max(...Object.values(s.cost.byTask));
  return (
    <>
      {head}
      <Kpis
        cards={[
          {
            label: "Claude cost",
            value: dollars(cost),
            note: <Change now={cost} before={s.cost.before} range={range} plain />,
          },
          {
            label: "Cost per answer",
            value: answers ? dollars(cost / answers) : "$0.00",
            note: `${count(answers)} ${answers === 1 ? "answer" : "answers"} practised`,
          },
          {
            label: "Cost per person",
            value: s.activePeople ? dollars(cost / s.activePeople) : "$0.00",
            note: `${count(s.activePeople)} ${s.activePeople === 1 ? "person" : "people"} practised`,
          },
          {
            label: "Monthly limit used",
            value: `${cap.percent}%`,
            note: `${dollars(s.month.cost)} of ${dollars(s.month.cap, false)}`,
            tone: cap.tone,
          },
        ]}
      />
      <div className="adr-two">
        <Panel title="Claude cost" side={last}>
          <div className="adr-pad">
            <BarChart
              title="Cost"
              byDay={s.cost.byDay}
              today={s.today}
              unit="dollars"
              empty="Claude has not been used in this period."
            />
          </div>
        </Panel>
        <Panel title="Answers practised" side={last}>
          <div className="adr-pad">
            <BarChart
              title="Answers"
              byDay={s.answers.byDay}
              today={s.today}
              unit="count"
              empty="No answers in this period."
            />
          </div>
        </Panel>
        <Panel title="Cost by task" side={last}>
          {cost > 0 ? (
            <ul className="adr-tasks">
              {AI_TASKS.map((t) => (
                <li key={t}>
                  <span>
                    <b>{AI_TASK_LABEL[t]}</b>
                    <b>{dollars(s.cost.byTask[t])}</b>
                  </span>
                  <i aria-hidden="true">
                    <u style={{ width: `${(s.cost.byTask[t] / most) * 100}%` }} />
                  </i>
                  <small>{Math.round((s.cost.byTask[t] / cost) * 100)}% of the cost</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ad-empty">Each task is compared here once Claude is used.</p>
          )}
        </Panel>
        <Panel title="Highest cost this month">
          {s.highestCost.length === 0 && <p className="ad-empty">Nobody has used Claude this month.</p>}
          {s.highestCost.map((p) => {
            const name = p.name || (opens ? p.email : "Name not known yet");
            const inner = (
              <>
                <Avatar name={name} small />
                <span className="ad-line-text">
                  <b>{name}</b>
                  <small>
                    {p.practicesThisWeek} {p.practicesThisWeek === 1 ? "practice" : "practices"} this week
                  </small>
                </span>
                <b>{dollars(p.cost)}</b>
              </>
            );
            return opens ? (
              <Link key={p.id} href={`/admin/recall/people/${p.id}`} className="ad-line">
                {inner}
              </Link>
            ) : (
              <div key={p.id} className="ad-line">
                {inner}
              </div>
            );
          })}
        </Panel>
      </div>
      <section className="ad-card" aria-labelledby="videos-h">
        <h2 id="videos-h">Videos kept online</h2>
        <p className="ad-hint">
          {s.storage.ready
            ? `${count(s.storage.videos)} ${s.storage.videos === 1 ? "video uses" : "videos use"} ${storage(s.storage.bytes)} of storage.`
            : "Video storage is not connected yet, so videos stay on people’s own devices."}
        </p>
        {can(admin.role, "recall.manage") && (
          <div className="ad-inline">
            <Link href="/admin/recall/settings#videos" className="sp-btn sp-btn--sm">
              Change how many a person may keep
            </Link>
          </div>
        )}
      </section>
      <section className="ad-card" aria-labelledby="cap-h">
        <h2 id="cap-h">Monthly limit</h2>
        <div className="adr-meter" data-tone={cap.tone} aria-hidden="true">
          <i style={{ width: `${Math.min(100, cap.percent)}%` }} />
        </div>
        <p className="ad-hint">
          {dollars(s.month.cost)} of {dollars(s.month.cap, false)} used this month. The overview warns you at 80%. At
          100% Recall uses its built-in questions and feedback until the 1st.
        </p>
        {can(admin.role, "recall.manage") && (
          <div className="ad-inline">
            <Link href="/admin/recall/settings#cap" className="sp-btn sp-btn--sm">
              Change the limit
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
