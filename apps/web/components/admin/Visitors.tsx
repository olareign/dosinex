import { VISITOR_SITES, type VisitorAnswer, type VisitorReport, type VisitorSite } from "@dosinex/shared";
import type { Range } from "@dosinex/recall/admin";
import { api, ApiError } from "@/lib/api";
import { formatNaira } from "@/content/billing";
import { BarChart } from "./recall/BarChart";
import { count, RANGE_LABEL } from "./recall/figures";
import { Change, Head, Kpis, Panel, RangeSwitch } from "./recall/parts";

type Named = VisitorReport["pages"];

/** Visitors to Dosinex or Recall. Both pages are this one, so they always show the same things. */
export async function Visitors({
  email,
  site,
  range,
  path,
}: {
  email: string;
  site: VisitorSite;
  range: Range;
  path: string;
}) {
  const answer = await api<VisitorAnswer>(email, "v1/admin/visitors", { query: { site, days: range } }).catch(
    (err: unknown) => {
      if (err instanceof ApiError) return { state: "away" as const };
      throw err;
    },
  );
  return <VisitorsView answer={answer} site={site} range={range} path={path} />;
}

export function VisitorsView({
  answer,
  site,
  range,
  path,
}: {
  answer: VisitorAnswer | { state: "away" };
  site: VisitorSite;
  range: Range;
  path: string;
}) {
  const { label, property } = VISITOR_SITES[site];
  const google = `https://analytics.google.com/analytics/web/#/p${property}/reports/intelligenthome`;
  return (
    <>
      <Head title="Visitors" note={`Who comes to ${label}, what they look at and where they came from.`}>
        <RangeSwitch path={path} range={range} />
      </Head>
      {answer.state === "ok" ? (
        <Figures r={answer.report} range={range} />
      ) : (
        <Missing state={answer.state} retry={`${path}?days=${range}`} />
      )}
      <p className="ad-hint">
        Only people who said yes to Google Analytics are counted, so the real numbers are higher. Today is still being
        added up.{" "}
        <a href={google} target="_blank" rel="noreferrer">
          Open Google Analytics
        </a>
      </p>
    </>
  );
}

const MISSING = {
  not_set_up: [
    "Google Analytics is not connected",
    "Visits are being counted, but this dashboard has no key to read them yet. Until it does, you can see everything in Google Analytics.",
  ],
  refused: [
    "Google Analytics refused the key",
    "Check that the key’s email address is still a Viewer of this property in Google Analytics, under Property access management.",
  ],
  away: ["Google Analytics did not answer", "Try again in a minute. Nothing is lost: visits are still being counted."],
} as const;
function Missing({ state, retry }: { state: keyof typeof MISSING; retry: string }) {
  const [title, text] = MISSING[state];
  return (
    <section className="ad-card ad-oops" role="alert">
      <h2>{title}</h2>
      <p>{text}</p>
      {state !== "not_set_up" && (
        <div className="ad-inline">
          {/* A plain link loads the page again from the server. */}
          <a href={retry} className="sp-btn sp-btn--primary">
            Try again
          </a>
        </div>
      )}
    </section>
  );
}

const DEVICE: Record<string, string> = { mobile: "Phone", desktop: "Computer", tablet: "Tablet", "smart tv": "TV" };
const SOURCE: Record<string, string> = { "(direct)": "Typed the address or a saved link" };
const named = (list: Named, names: Record<string, string>) =>
  list.map((x) => ({ ...x, name: names[x.name] ?? x.name }));

function Figures({ r, range }: { r: VisitorReport; range: Range }) {
  const last = <span className="ad-muted">Last {RANGE_LABEL[range]}</span>;
  const change = (f: { now: number; before: number }) => <Change now={f.now} before={f.before} range={range} />;
  const top = (title: string, list: Named, empty: string) => (
    <Panel title={title} side={last}>
      <Top list={list} empty={empty} />
    </Panel>
  );
  return (
    <>
      <Kpis
        cards={[
          { label: "On the site now", value: count(r.live), note: "In the last 30 minutes" },
          { label: "Visitors", value: count(r.visitors.now), note: change(r.visitors) },
          { label: "Pages viewed", value: count(r.views.now), note: change(r.views) },
          { label: "Sign-ups", value: count(r.signUps.now), note: change(r.signUps) },
          {
            label: "Payments",
            value: count(r.payments.now),
            note: r.income.now ? `${formatNaira(r.income.now * 100)} paid` : "Nothing paid yet",
          },
        ]}
      />
      <div className="adr-two">
        <Panel title="Visitors" side={last}>
          <div className="adr-pad">
            <BarChart
              title="Visitors"
              byDay={r.visitorsByDay}
              today={r.today}
              unit="count"
              empty="No visitors counted in this period."
            />
          </div>
        </Panel>
        <Panel title="Pages viewed" side={last}>
          <div className="adr-pad">
            <BarChart
              title="Pages viewed"
              byDay={r.viewsByDay}
              today={r.today}
              unit="count"
              empty="No pages viewed in this period."
            />
          </div>
        </Panel>
        {top("Most viewed pages", r.pages, "Pages appear here once people visit.")}
        {top("Where they came from", named(r.sources, SOURCE), "Google, WhatsApp, LinkedIn and others appear here.")}
        {top("Countries", r.countries, "Countries appear here once people visit.")}
        {top("Devices", named(r.devices, DEVICE), "Phones and computers are compared here.")}
        {top(
          "What they did",
          r.actions.filter((a) => a.n),
          "Reading to the end, sending a form and downloads.",
        )}
        {top("Links followed", r.links, "Nobody has followed a link out yet.")}
        {top("What they searched for", r.searches, "Nobody has searched yet.")}
      </div>
    </>
  );
}

function Top({ list, empty }: { list: Named; empty: string }) {
  if (!list.length) return <p className="ad-empty">{empty}</p>;
  const most = Math.max(...list.map((x) => x.n), 1);
  return (
    <ul className="adr-tasks">
      {list.map((x) => (
        <li key={x.name}>
          <span>
            <b className="adr-name">{x.name}</b>
            <b>{count(x.n)}</b>
          </span>
          <i aria-hidden="true">
            <u style={{ width: `${(x.n / most) * 100}%` }} />
          </i>
        </li>
      ))}
    </ul>
  );
}
