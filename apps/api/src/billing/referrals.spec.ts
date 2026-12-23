import { applyRewards, claimReferral, countDue, setReferralCode, type OpenReward } from "@dosinex/shared";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb } from "../testing/pg.js";
import { BillingService } from "./billing.service.js";

const NOW = new Date("2026-12-23T10:00:00.000Z");
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
let db: Awaited<ReturnType<typeof testDb>>;

const user = async (name: string, isDemo = false, status = "published") => {
  const email = `${name}@example.test`;
  await db.query(
    "insert into users (id, email, slug, role, name, created_at, is_demo) values ($1, $2, $1, 'engineer', $1, $3, $4)",
    [name, email, NOW.toISOString(), isDemo],
  );
  await db.query("insert into sites (slug, draft, draft_updated_at) values ($1, $2::jsonb, $3)", [
    name,
    JSON.stringify({ settings: { status } }),
    NOW.toISOString(),
  ]);
  return email;
};
const rules = (referrals: Record<string, unknown>) =>
  db.query(
    `insert into platform_settings (id, value, updated_at) values (1, $1::jsonb, now())
     on conflict (id) do update set value = excluded.value`,
    [JSON.stringify({ referrals: { enabled: true, ...referrals } })],
  );
const rewards = () =>
  db.query<{ kind: string; status: string; amount_kobo: number | null; payment_ref: string | null }>(
    "select kind, status, amount_kobo, payment_ref from referral_rewards order by created_at, id",
  );
/** Paystack that says every checkout was paid in full, at the amount we asked for. */
const billing = () => {
  const asked = new Map<string, number>();
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith("/initialize")) {
      const body = JSON.parse(String(init?.body));
      asked.set(body.reference, Number(body.amount));
      return Response.json({
        status: true,
        data: { authorization_url: "https://checkout.paystack.com/x", reference: body.reference },
      });
    }
    const reference = String(url).split("/").pop()!;
    return Response.json({
      status: true,
      data: { id: 1, reference, status: "success", amount: asked.get(reference), currency: "NGN" },
    });
  });
  const service = new BillingService(db, { secret: "sk_test_x", webUrl: "https://dosinex.test" }, { fetch });
  const refs = () => [...asked.keys()];
  return {
    service,
    asked,
    async buy(email: string, now: Date) {
      expect(await service.checkout(email, "talent_30", now)).toMatchObject({ ok: true });
      return service.settle(refs().at(-1)!, () => now);
    },
    refs,
  };
};

let ada: string;
let ben: string;
beforeAll(async () => {
  db = await testDb();
}, 60_000);

beforeEach(async () => {
  await db.query(
    "truncate users, sites, payments, platform_settings, referral_codes, referrals, referral_rewards cascade",
  );
  ada = await user("ada");
  ben = await user("ben");
  await setReferralCode(db, ada, "ada-refers", NOW);
});

describe("who can refer whom", () => {
  it("does nothing while referrals are off", async () => {
    expect(await claimReferral(db, ben, "ada-refers", NOW)).toBe("off");
  });

  it("refuses unknown codes, your own, a circle, a second referrer, demo accounts and suspended pages", async () => {
    await rules({});
    expect(await claimReferral(db, ben, "nobody", NOW)).toBe("unknown_code");
    expect(await claimReferral(db, ada, "ada-refers", NOW)).toBe("own_code");
    expect(await claimReferral(db, ben, "ada-refers", NOW)).toBe("claimed");
    expect(await claimReferral(db, ben, "ada-refers", NOW)).toBe("already");
    await setReferralCode(db, ben, "ben-refers", NOW);
    expect(await claimReferral(db, ada, "ben-refers", NOW)).toBe("circular");
    await setReferralCode(db, await user("demo", true), "demo-code", NOW);
    await setReferralCode(db, await user("sus", false, "suspended"), "sus-code", NOW);
    const cara = await user("cara");
    expect(await claimReferral(db, cara, "demo-code", NOW)).toBe("unknown_code");
    expect(await claimReferral(db, cara, "sus-code", NOW)).toBe("unknown_code");
  });

  it("keeps codes unique, and fixed once someone has joined with them", async () => {
    await rules({});
    expect(await setReferralCode(db, ben, "ada-refers", NOW)).toBe("taken");
    expect(await setReferralCode(db, ada, "ada-new", NOW)).toBe("saved");
    await claimReferral(db, ben, "ada-new", NOW);
    expect(await setReferralCode(db, ada, "ada-again", NOW)).toBe("in_use");
    expect(await setReferralCode(db, ada, "ada-new", NOW)).toBe("saved");
  });
});

it("accepts the code of a page saved before pages had a status", async () => {
  await rules({});
  await db.query("update sites set draft = '{}'::jsonb where slug = 'ada'");
  expect(await claimReferral(db, ben, "ada-refers", NOW)).toBe("claimed");
});

describe("what a referral earns", () => {
  it("counts at the first payment, once, however often it settles", async () => {
    await rules({ reward: "fixed", fixedKobo: 1_000_00 });
    await claimReferral(db, ben, "ada-refers", NOW);
    expect(await rewards()).toHaveLength(0);
    const b = billing();
    await b.buy(ben, later(1));
    await Promise.all([countDue(db, later(2)), countDue(db, later(2)), b.buy(ben, later(3))]);
    expect(await rewards()).toMatchObject([{ kind: "cash", status: "open", amount_kobo: 1_000_00 }]);
  });

  it("counts at sign-up when that is the rule, and later rule changes leave earned rewards alone", async () => {
    await rules({ countsOn: "signup", fixedKobo: 500_00 });
    await claimReferral(db, ben, "ada-refers", NOW);
    await rules({ countsOn: "signup", fixedKobo: 9_000_00 });
    await countDue(db, later(5));
    expect(await rewards()).toMatchObject([{ amount_kobo: 500_00 }]);
  });

  it("ignores payments made before the person was referred", async () => {
    await rules({});
    await billing().buy(ben, NOW);
    await claimReferral(db, ben, "ada-refers", later(1));
    expect(await rewards()).toHaveLength(0);
  });

  it("gives a share of what they paid", async () => {
    await rules({ reward: "percent", percent: 10 });
    await claimReferral(db, ben, "ada-refers", NOW);
    await billing().buy(ben, later(1));
    expect(await rewards()).toMatchObject([{ kind: "cash", amount_kobo: 300_00 }]);
  });

  it("gives free Pro days for every set of people, and starts again after each set", async () => {
    await rules({ countsOn: "signup", reward: "free_days", everyReferrals: 2, freeDays: 30 });
    for (const [i, n] of ["p1", "p2", "p3", "p4", "p5"].entries())
      await claimReferral(db, await user(n), "ada-refers", later(i));
    expect(await rewards()).toMatchObject([{ kind: "days" }, { kind: "days" }]);
    const [row] = await db.query<{ pro_until: Date }>("select pro_until from users where email = $1", [ada]);
    expect(new Date(row!.pro_until).getTime()).toBe(later(1).getTime() + 60 * 86_400_000);
  });
});

describe("spending rewards", () => {
  const credit = (id: string, amountKobo: number): OpenReward => ({ id, kind: "credit", amountKobo, percent: 0 });
  const off = (id: string, percent: number): OpenReward => ({ id, kind: "discount", amountKobo: 0, percent });

  it("takes the best discount, then the credits that fit, and always leaves something to charge", () => {
    expect(applyRewards(3_000_00, [off("a", 10), off("b", 50), credit("c", 500_00), credit("d", 2_000_00)])).toEqual({
      payKobo: 1_000_00,
      offKobo: 2_000_00,
      used: ["b", "c"],
    });
    expect(applyRewards(1_500_00, [off("a", 100)]).payKobo).toBe(100_00);
    expect(applyRewards(1_500_00, [])).toEqual({ payKobo: 1_500_00, offKobo: 0, used: [] });
  });

  it("comes off the next payment once, and never pays for two", async () => {
    await rules({ countsOn: "signup", payout: "credit", fixedKobo: 500_00 });
    await claimReferral(db, ben, "ada-refers", NOW);
    const b = billing();
    await b.service.checkout(ada, "talent_30", later(1));
    await b.service.checkout(ada, "talent_30", later(2));
    const [first, second] = b.refs();
    expect([...b.asked.values()]).toEqual([2_500_00, 2_500_00]);
    // Both were opened with the same credit. The newer one holds it; paying the older one needs a person to look.
    expect(await b.service.settle(first!, () => later(3))).toMatchObject({ state: "review" });
    expect(await b.service.settle(second!, () => later(4))).toMatchObject({ state: "paid" });
    expect(await rewards()).toMatchObject([{ status: "used", payment_ref: second }]);
    await b.service.checkout(ada, "talent_30", later(5));
    expect([...b.asked.values()].at(-1)).toBe(3_000_00);
  });
});
