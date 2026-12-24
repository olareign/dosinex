import { installsInWords } from "@dosinex/recall/install";
import { can } from "@dosinex/shared";
import { Chip } from "@/components/admin/badges";
import { BarChart } from "@/components/admin/recall/BarChart";
import { capUse, count, dollars, RANGE_LABEL, sum } from "@/components/admin/recall/figures";
import {
  Change,
  Head,
  Kpis,
  Line,
  Panel,
  RangeSwitch,
  RecallAway,
  type KpiCard,
} from "@/components/admin/recall/parts";
import { LocalTime } from "@/components/cms/LocalTime";
import { recallRange, type SearchParams } from "@/lib/admin-query";
import { requireAdmin } from "@/lib/admin-session";
import { fromRecall, recallAdmin } from "@/lib/recall-admin";

const HERE = "/admin/recall";
const CLAUDE = {
  on: { tone: "green", label: "Working", note: "No calls yet" },
  off: { tone: "grey", label: "Off", note: "Switched off in Plans & features" },
  limit: { tone: "red", label: "Limit reached", note: "Using the built-in questions until the 1st" },
  no_key: { tone: "grey", label: "Not set up", note: "Using the built-in questions" },
} as const;

export default async function RecallOverview({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const admin = await requireAdmin("recall.view");
  const range = recallRange(await searchParams);
  const answer = await fromRecall(recallAdmin(admin).summary(range));
  const head = (
    <Head title="Recall overview">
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
  const costs = can(admin.role, "recall.usage");
  const cap = capUse(s.month.cost, s.month.cap);
  const answers = sum(s.answers.byDay);
  const claude = CLAUDE[s.claude.state];

  const cards: KpiCard[] = [
    {
      label: "People with access",
      value: count(s.people.free + s.people.member),
      note: `${count(s.activePeople)} practised in ${RANGE_LABEL[range]}`,
      href: "/admin/recall/people",
    },
    {
      label: "Waiting for access",
      value: count(s.people.waiting),
      note: s.people.waiting ? "They asked to come in" : "Nobody is waiting",
      tone: s.people.waiting ? "amber" : undefined,
      href: "/admin/recall/waiting",
    },
    {
      label: "Practices",
      value: count(s.practices.total),
      note: <Change now={s.practices.total} before={s.practices.before} range={range} />,
    },
    costs
      ? {
          label: "Claude cost",
          value: dollars(sum(s.cost.byDay)),
          note: `${cap.percent}% of this month’s limit used`,
          tone: cap.tone,
          href: "/admin/recall/usage",
        }
      : {
          label: "Answers practised",
          value: count(answers),
          note: <Change now={answers} before={s.answers.before} range={range} />,
        },
  ];

  const attention = [
    ...(costs && cap.tone !== "green"
      ? [
          {
            key: "cap",
            title:
              cap.tone === "red"
                ? "This month’s Claude limit is used up"
                : `${cap.percent}% of the Claude limit is used`,
            note: cap.tone === "red" ? "People get the built-in questions until the 1st" : "It starts again on the 1st",
            tone: cap.tone as "red" | "amber",
            label: cap.tone === "red" ? "Limit reached" : "Check soon",
            href: "/admin/recall/usage",
          },
        ]
      : []),
    ...(s.failedEmails
      ? [
          {
            key: "emails",
            title: s.failedEmails === 1 ? "1 email did not go out" : `${s.failedEmails} emails did not go out`,
            note: "See why, then send it again",
            tone: "red" as const,
            label: "Failed",
            href: opens ? "/admin/recall/emails?state=failed" : undefined,
          },
        ]
      : []),
    ...s.sortingFailed.map((p) => ({
      key: `sort-${p.id}`,
      title: `${(opens && (p.name || p.email)) || p.name || "Someone"}’s memory could not be sorted`,
      note: "Ask them to paste it again. Nothing they saved is lost.",
      tone: "red" as const,
      label: "Failed",
      href: opens ? `/admin/recall/people/${p.id}` : undefined,
    })),
    ...s.waiting.map((p) => ({
      key: p.id,
      title: `${p.name || (opens ? p.email : "Someone")} asked for access`,
      note: <LocalTime iso={p.askedAt} format="date" />,
      tone: "amber" as const,
      label: "Waiting",
      href: "/admin/recall/waiting",
    })),
  ].sort((a, b) => Number(b.tone === "red") - Number(a.tone === "red"));

  return (
    <>
      {head}
      <Kpis cards={cards} />
      <div className="adr-two">
        <Panel
          title="Needs your attention"
          side={
            <Chip tone={attention.length ? (attention.some((a) => a.tone === "red") ? "red" : "amber") : "green"}>
              {attention.length ? `${attention.length} open` : "All clear"}
            </Chip>
          }
        >
          {attention.length === 0 && <p className="ad-empty">Nothing is waiting for you.</p>}
          {attention.slice(0, 6).map(({ key, tone, label, ...a }) => (
            <Line key={key} {...a} end={<Chip tone={tone}>{label}</Chip>} />
          ))}
        </Panel>
        <Panel title="Service status">
          <Line title="Recall" note="Answered just now" end={<Chip tone="green">Working</Chip>} />
          <Line
            title="Claude"
            note={
              s.claude.state === "on" && s.claude.lastAt ? (
                <>
                  Last reply <LocalTime iso={s.claude.lastAt} format="datetime" />
                </>
              ) : (
                claude.note
              )
            }
            end={<Chip tone={claude.tone}>{claude.label}</Chip>}
          />
          <Line
            title="CVs from Dosinex"
            note={
              s.cvs.lastAt ? (
                <>
                  Last shared <LocalTime iso={s.cvs.lastAt} format="datetime" />
                </>
              ) : (
                "None shared yet"
              )
            }
            end={<Chip tone={s.cvs.on ? "green" : "grey"}>{s.cvs.on ? "On" : "Off"}</Chip>}
          />
          {s.installs && <Line title="Installed as an app" note={installsInWords(s.installs)} />}
          <Line title="Passes" note="Sales open once payments are tested" end={<Chip tone="grey">Not on sale</Chip>} />
        </Panel>
      </div>
      <Panel
        title="Answers practised"
        side={
          <span className="adr-side">
            <b>{count(answers)}</b> in {RANGE_LABEL[range]}
          </span>
        }
      >
        <div className="adr-pad">
          <BarChart
            title="Answers"
            byDay={s.answers.byDay}
            today={s.today}
            unit="count"
            empty="No answers yet. They show here after someone’s first practice."
          />
        </div>
      </Panel>
    </>
  );
}
