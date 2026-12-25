import { createSign } from "node:crypto";
import { VISITOR_SITES, type VisitorQuery, type VisitorReport } from "@dosinex/shared";
import { z } from "zod";

/*
 * Reads figures from Google Analytics. Plain `fetch`: one sign-in and two kinds of question.
 * Docs: https://developers.google.com/identity/protocols/oauth2/service-account#httprest and
 * https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/batchRunReports
 */

export const GoogleKey = z.object({ client_email: z.email(), private_key: z.string().includes("PRIVATE KEY") });
export type GoogleKey = z.infer<typeof GoogleKey>;

export class GoogleError extends Error {
  constructor(
    message: string,
    /** "refused": the key or its access is wrong, so trying again will not help. */
    readonly kind: "refused" | "away",
  ) {
    super(message);
    this.name = "GoogleError";
  }
}

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const TIMEOUT_MS = 15_000;
const ZONE = "Africa/Lagos";

async function send(fetchFn: typeof fetch, url: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchFn(url, { ...init, method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new GoogleError("Google did not answer", "away");
  }
  // The body can repeat what was sent, so only the status goes in the error.
  if (!res.ok)
    throw new GoogleError(
      `Google answered ${res.status}`,
      [400, 401, 403, 404].includes(res.status) ? "refused" : "away",
    );
  return res.json().catch(() => {
    throw new GoogleError("Google sent something unreadable", "away");
  });
}

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
/** A one-hour pass that can only read Analytics. */
async function signIn(key: GoogleKey, now: Date, fetchFn: typeof fetch): Promise<{ token: string; until: number }> {
  const iat = Math.floor(now.getTime() / 1000);
  const claims = { iss: key.client_email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 };
  const body = `${b64({ alg: "RS256", typ: "JWT" })}.${b64(claims)}`;
  let signature: string;
  try {
    signature = createSign("RSA-SHA256").update(body).sign(key.private_key, "base64url");
  } catch {
    throw new GoogleError("The Google key cannot be used", "refused");
  }
  const answer = z.object({ access_token: z.string(), expires_in: z.number() }).safeParse(
    await send(fetchFn, TOKEN_URL, {
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${body}.${signature}`,
      }),
    }),
  );
  if (!answer.success) throw new GoogleError("Google sent something unexpected", "away");
  return { token: answer.data.access_token, until: now.getTime() + (answer.data.expires_in - 120) * 1000 };
}

const Cell = z.object({ value: z.string() });
const Report = z.object({
  // Left out by Google when there is nothing to report.
  rows: z
    .array(z.object({ dimensionValues: z.array(Cell).default([]), metricValues: z.array(Cell).default([]) }))
    .default([]),
});
const Batch = z.object({ reports: z.array(Report) });
type Report = z.infer<typeof Report>;

const by = (dimension: string, metric: string, limit: number, extra: object = {}) => ({
  dimensions: [{ name: dimension }],
  metrics: [{ name: metric }],
  orderBys: [{ metric: { metricName: metric }, desc: true }],
  limit: String(limit),
  ...extra,
});
const when = (fieldName: string, values: string[]) => ({
  dimensionFilter: { filter: { fieldName, inListFilter: { values } } },
});

const day = (now: Date, ago: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(now.getTime() - ago * 86_400_000));

const num = (v: string | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const NOTHING = new Set(["", "(not set)", "(data not available)"]);
const list = (r: Report | undefined) =>
  (r?.rows ?? [])
    .map((x) => ({ name: x.dimensionValues[0]?.value ?? "", n: num(x.metricValues[0]?.value) }))
    .filter((x) => !NOTHING.has(x.name));

const ACTIONS: Record<string, string> = {
  scroll: "Read to the end of a page",
  form_submit: "Sent a form",
  file_download: "Downloaded a file",
  video_start: "Played a video",
};

export function makeGoogleAnalytics(key: GoogleKey, fetchFn: typeof fetch = fetch) {
  let pass: { token: string; until: number } | null = null;

  return async function report({ site, days }: VisitorQuery, now: Date): Promise<VisitorReport> {
    if (!pass || pass.until <= now.getTime()) pass = await signIn(key, now, fetchFn);
    const base = `https://analyticsdata.googleapis.com/v1beta/properties/${VISITOR_SITES[site].property}`;
    const headers = { Authorization: `Bearer ${pass.token}`, "Content-Type": "application/json" };
    const post = (path: string, body: object) =>
      send(fetchFn, `${base}:${path}`, { headers, body: JSON.stringify(body) });

    const current = { startDate: day(now, days - 1), endDate: day(now, 0), name: "now" };
    const before = { startDate: day(now, days * 2 - 1), endDate: day(now, days), name: "before" };
    const over = { dateRanges: [current] };
    const both = { dateRanges: [current, before] };
    // Google takes five questions at a time.
    const answers = await Promise.all([
      post("batchRunReports", {
        requests: [
          { metrics: ["activeUsers", "screenPageViews", "totalRevenue"].map((name) => ({ name })), ...both },
          {
            dimensions: [{ name: "date" }],
            metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }],
            limit: "100",
            ...over,
          },
          {
            ...by("eventName", "eventCount", 50),
            ...both,
            ...when("eventName", ["sign_up", "purchase", ...Object.keys(ACTIONS)]),
          },
          { ...by("pagePath", "screenPageViews", 10), ...over },
          { ...by("sessionSource", "sessions", 10), ...over },
        ],
      }),
      post("batchRunReports", {
        requests: [
          { ...by("country", "activeUsers", 8), ...over },
          { ...by("deviceCategory", "activeUsers", 5), ...over },
          { ...by("searchTerm", "eventCount", 10), ...over, ...when("eventName", ["view_search_results"]) },
          { ...by("linkDomain", "eventCount", 10), ...over, ...when("eventName", ["click"]) },
        ],
      }),
      post("runRealtimeReport", { metrics: [{ name: "activeUsers" }] }),
    ]);
    const [first, second, live] = [
      Batch.safeParse(answers[0]),
      Batch.safeParse(answers[1]),
      Report.safeParse(answers[2]),
    ];
    if (!first.success || !second.success || !live.success)
      throw new GoogleError("Google sent something unexpected", "away");

    const [totals, daily, events, pages, sources] = first.data.reports;
    const [countries, devices, searches, links] = second.data.reports;
    // With two periods, Google adds the period's name as the last dimension.
    const total = (metric: number) => {
      const of = (period: string) =>
        num(totals?.rows.find((r) => r.dimensionValues.at(-1)?.value === period)?.metricValues[metric]?.value);
      return { now: of("now"), before: of("before") };
    };
    const happened = (name: string) => {
      const of = (period: string) =>
        num(
          events?.rows.find((r) => r.dimensionValues[0]?.value === name && r.dimensionValues.at(-1)?.value === period)
            ?.metricValues[0]?.value,
        );
      return { now: of("now"), before: of("before") };
    };
    // Days without a visit are missing from Google's answer.
    const perDay = new Map(daily?.rows.map((r) => [r.dimensionValues[0]?.value, r.metricValues]));
    const dates = Array.from({ length: days }, (_, i) => day(now, days - 1 - i).replaceAll("-", ""));
    const income = total(2);

    return {
      live: num(live.data.rows[0]?.metricValues[0]?.value),
      today: day(now, 0),
      visitors: total(0),
      views: total(1),
      signUps: happened("sign_up"),
      payments: happened("purchase"),
      income: { now: Math.round(income.now), before: Math.round(income.before) },
      visitorsByDay: dates.map((d) => num(perDay.get(d)?.[0]?.value)),
      viewsByDay: dates.map((d) => num(perDay.get(d)?.[1]?.value)),
      pages: list(pages),
      sources: list(sources),
      countries: list(countries),
      devices: list(devices),
      searches: list(searches),
      links: list(links),
      actions: Object.entries(ACTIONS).map(([event, name]) => ({ name, n: happened(event).now })),
    };
  };
}
