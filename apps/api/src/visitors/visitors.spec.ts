import { generateKeyPairSync } from "node:crypto";
import type { Db } from "@dosinex/shared";
import { VisitorReport } from "@dosinex/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppConfig, loadEnv, readGoogleKey } from "../config/app-config.js";
import { GoogleError, makeGoogleAnalytics } from "./google-analytics.js";
import { VisitorsController } from "./visitors.module.js";

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const key = { client_email: "reader@example.iam.gserviceaccount.com", private_key: privateKey };
const NOW = new Date("2026-12-25T23:30:00Z"); // already the 26th in Nigeria

const row = (dims: string[], ...values: (string | number)[]) => ({
  dimensionValues: dims.map((value) => ({ value })),
  metricValues: values.map((v) => ({ value: String(v) })),
});
type Asked = { url: string; body: string };
function google(answers: { status?: number; first?: unknown; empty?: boolean } = {}) {
  const asked: Asked[] = [];
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
  const fetchFn = (async (url: string, init: RequestInit) => {
    asked.push({ url, body: String(init.body) });
    if (url.includes("/token")) return json({ access_token: "pass", expires_in: 3600 });
    if (answers.status) return json({ error: "secret detail" }, answers.status);
    if (url.endsWith("runRealtimeReport")) return json(answers.empty ? {} : { rows: [row([], 4)] });
    if (answers.empty) return json({ reports: [{}, {}, {}, {}, {}] });
    if (String(init.body).includes('"date"'))
      return json(
        answers.first ?? {
          reports: [
            { rows: [row(["now"], 120, 400, 12500.4), row(["before"], 100, 300, 0)] },
            { rows: [row(["20261226"], 9, 20), row(["20261224"], 5, 11)] },
            { rows: [row(["sign_up", "now"], 6), row(["sign_up", "before"], 2), row(["scroll", "now"], 50)] },
            { rows: [row(["/"], 200), row(["(not set)"], 3)] },
            { rows: [row(["google"], 40)] },
          ],
        },
      );
    return json({ reports: [{ rows: [row(["Nigeria"], 90)] }, { rows: [row(["mobile"], 80)] }, {}, {}] });
  }) as typeof fetch;
  return { asked, fetchFn };
}

describe("reading Google Analytics", () => {
  it("fills every day, compares with the period before, and leaves out blanks", async () => {
    const g = google();
    const r = await makeGoogleAnalytics(key, g.fetchFn)({ site: "dosinex", days: 7 }, NOW);
    expect(() => VisitorReport.parse(r)).not.toThrow();
    expect(r).toMatchObject({
      live: 4,
      today: "2026-12-26",
      visitors: { now: 120, before: 100 },
      income: { now: 12500, before: 0 },
      signUps: { now: 6, before: 2 },
      payments: { now: 0, before: 0 },
      visitorsByDay: [0, 0, 0, 0, 5, 0, 9],
      pages: [{ name: "/", n: 200 }],
      searches: [],
    });
    expect(r.actions[0]).toEqual({ name: "Read to the end of a page", n: 50 });
  });
  it("asks the right property for two periods that do not overlap", async () => {
    const g = google();
    await makeGoogleAnalytics(key, g.fetchFn)({ site: "recall", days: 7 }, NOW);
    const first = g.asked.find((a) => a.body.includes('"before"'))!;
    expect(first.url).toContain("properties/571594101:batchRunReports");
    expect(JSON.parse(first.body).requests[0].dateRanges).toEqual([
      { startDate: "2026-12-20", endDate: "2026-12-26", name: "now" },
      { startDate: "2026-12-13", endDate: "2026-12-19", name: "before" },
    ]);
  });
  it("signs in once for many questions", async () => {
    const g = google();
    const ask = makeGoogleAnalytics(key, g.fetchFn);
    await ask({ site: "dosinex", days: 7 }, NOW);
    await ask({ site: "recall", days: 7 }, NOW);
    expect(g.asked.filter((a) => a.url.includes("/token"))).toHaveLength(1);
  });
  it("reads a site nobody has visited as zeros", async () => {
    const r = await makeGoogleAnalytics(key, google({ empty: true }).fetchFn)({ site: "recall", days: 30 }, NOW);
    expect(r.visitors).toEqual({ now: 0, before: 0 });
    expect(r.visitorsByDay).toHaveLength(30);
  });
  it.each([
    [403, "refused"],
    [500, "away"],
    [429, "away"],
  ])("says what a %s means without repeating Google's words", async (status, kind) => {
    const err = await makeGoogleAnalytics(key, google({ status }).fetchFn)({ site: "dosinex", days: 7 }, NOW).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(GoogleError);
    expect(err).toMatchObject({ kind });
    expect(String(err)).not.toContain("secret detail");
  });
});

describe("the key", () => {
  afterEach(() => vi.restoreAllMocks());
  it("is read as JSON or base64, and a damaged one is switched off without being shown", () => {
    const text = JSON.stringify(key);
    expect(readGoogleKey(text)).toEqual(key);
    expect(readGoogleKey(Buffer.from(text).toString("base64"))).toEqual(key);
    expect(readGoogleKey(undefined)).toBeNull();
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(readGoogleKey('{"client_email":"hush@x.com"}')).toBeNull();
    expect(JSON.stringify(said.mock.calls)).not.toContain("hush");
  });
});

describe("who may see the figures", () => {
  const base = { DATABASE_URL: "postgres://u:p@localhost:5432/db", INTERNAL_API_SECRET: "x".repeat(40) };
  const make = (role?: string) => {
    const db = { query: async () => (role ? [{ role }] : []), batch: async () => undefined } as unknown as Db;
    return new VisitorsController(db, { env: loadEnv(base) } as AppConfig);
  };
  it.each(["owner", "manager"])("lets the %s in", async (role) => {
    expect(await make(role).report({ email: "a@x.com" }, {})).toEqual({ state: "not_set_up" });
  });
  it.each(["support", "finance", undefined])("refuses %s", async (role) => {
    await expect(make(role).report({ email: "a@x.com" }, {})).rejects.toMatchObject({ status: 403 });
  });
  it("refuses a site or period that is not offered", async () => {
    await expect(make("owner").report({ email: "a@x.com" }, { site: "other" })).rejects.toMatchObject({ status: 400 });
    await expect(make("owner").report({ email: "a@x.com" }, { days: "9999" })).rejects.toMatchObject({ status: 400 });
  });
});
