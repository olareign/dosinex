import { claimReferral, DEFAULT_SETTINGS, describeChanges, PlatformSettings, setReferralCode } from "@dosinex/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db";
import { adminStore } from "./admin";
import { referralStore } from "./referrals";

const store = referralStore(db);
const now = new Date("2026-12-23T12:00:00Z");
const actor = { id: "00000000-0000-4000-8000-000000000001", name: "Ada", email: "ada@example.test" };
const [REF, NEW] = ["ref@example.test", "new@example.test"];
const list = (over = {}) => store.referrers({ q: "", owedOnly: false, page: 1, pageSize: 25, ...over });

beforeEach(async () => {
  for (const email of [REF, NEW]) {
    const slug = email.split("@")[0];
    await db().query(
      "insert into users (id, email, slug, role, name, created_at) values ($1, $2, $1, 'engineer', $1, $3)",
      [slug, email, now.toISOString()],
    );
    await db().query(
      `insert into sites (slug, draft, draft_updated_at) values ($1, '{"settings":{"status":"draft"}}'::jsonb, $2)`,
      [slug, now.toISOString()],
    );
  }
  const referrals = { ...DEFAULT_SETTINGS.referrals, enabled: true, countsOn: "signup" as const };
  await db().query("insert into platform_settings (id, value, updated_at) values (1, $1::jsonb, $2)", [
    JSON.stringify({ ...DEFAULT_SETTINGS, referrals }),
    now.toISOString(),
  ]);
  await setReferralCode(db(), REF, "ref-code", now);
  expect(await claimReferral(db(), NEW, "ref-code", now)).toBe("claimed");
});

describe("referral records", () => {
  it("shows the referrer their code, people and money", async () => {
    expect(await store.mine(REF)).toMatchObject({
      code: "ref-code",
      codeFixed: true,
      joined: 1,
      counted: 1,
      cashOpenKobo: 500_00,
      people: [{ name: "new", counted: true }],
    });
    expect(await store.hasReferrer(NEW)).toBe(true);
    expect(await store.hasReferrer(REF)).toBe(false);
  });

  it("pays what the admin saw, once, and writes one line of history", async () => {
    expect(await store.markPaid(REF, 400_00, actor, "wrong amount", now)).toBe(false);
    const both = await Promise.all([1, 2].map(() => store.markPaid(REF, 500_00, actor, "paid", now)));
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(await store.totals()).toEqual({ joined: 1, counted: 1, owedKobo: 0, paidKobo: 500_00 });
    expect(await db().query("select detail from admin_history")).toEqual([{ detail: "paid" }]);
  });

  it("finds referrers by name or code, and those still owed", async () => {
    expect((await list({ q: "ref-c" })).rows).toMatchObject([{ email: REF, owedKobo: 500_00 }]);
    expect((await list({ q: "%" })).total).toBe(0);
    expect((await list({ owedOnly: true })).total).toBe(1);
    await store.markPaid(REF, 500_00, actor, "paid", now);
    expect((await list({ owedOnly: true })).total).toBe(0);
  });

  it("forgets a deleted person but keeps the referrer's reward", async () => {
    await adminStore(db).purgeAccount({ email: NEW, slug: "new" });
    expect(await store.mine(REF)).toMatchObject({ people: [{ name: "Deleted account" }], cashOpenKobo: 500_00 });
    await adminStore(db).purgeAccount({ email: REF, slug: "ref" });
    expect((await store.totals()).owedKobo).toBe(0);
  });
});

describe("referral rules", () => {
  it("refuses a share of a payment that counts before any payment", () => {
    const bad = { ...DEFAULT_SETTINGS, referrals: { reward: "percent", countsOn: "signup" } };
    expect(PlatformSettings.safeParse(bad).success).toBe(false);
  });

  it("says what changed in plain words", () => {
    const next = structuredClone(DEFAULT_SETTINGS);
    Object.assign(next.referrals, { enabled: true, reward: "free_days" });
    expect(describeChanges(DEFAULT_SETTINGS, next)).toEqual([
      "Referrals: switched on",
      "Referral reward: 30 free days of Pro for every 5 people",
    ]);
  });
});
