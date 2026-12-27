import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ mails: [] as { to: string; subject: string; text: string }[] }));
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  sendEmail: async (m: { to: string; subject: string; text: string }) => void state.mails.push(m),
}));
vi.stubEnv("RECALL_API_URL", "https://recall-api.test");
vi.stubEnv("RECALL_SHARED_SECRET", "s".repeat(40));

const { db } = await import("./db");
const { sendRecallEmails, settleRecallPass, tellAboutPasses } = await import("./recall-paid");

const reference = `rcl_${"a".repeat(32)}`;
const sale = { reference, payer: "Ada", days: 30, amountKobo: 2_300_000, paidAt: "2026-12-24T12:00:00.000Z" };
/** Recall's answers, by the end of the address. */
const recall = (answers: Record<string, [number, unknown]>) => {
  const f = vi.fn<typeof fetch>(async (url) => {
    const [status, body] = answers[String(url).split("/admin/")[1]!] ?? [404, {}];
    return Response.json(body, { status });
  });
  vi.stubGlobal("fetch", f);
  return f;
};

beforeEach(async () => {
  state.mails = [];
  vi.unstubAllGlobals();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await db().query("delete from admins");
  for (const [name, role, status] of [
    ["boss", "owner", "active"],
    ["left", "owner", "disabled"],
    ["help", "support", "active"],
  ])
    await db().query(
      "insert into admins (id, email, name, role, status, password_hash, created_at) values ($1, $2, $3, $4, $5, 'x', now())",
      [randomUUID(), `${name}@dosinex.test`, name, role, status],
    );
});

describe("a Recall pass paid through Paystack", () => {
  it("is settled by Recall, and the active Owners are told once", async () => {
    recall({ "payments/check": [200, { state: "paid", days: 30 }], "payments/untold": [200, [sale]] });
    expect(await settleRecallPass(reference)).toBe(true);
    expect(state.mails.map((m) => m.to)).toEqual(["boss@dosinex.test"]);
    expect(state.mails[0]!.text).toContain("Recall, Gold pass (30 days)");
    expect(state.mails[0]!.text).toContain("23,000");
  });
  it("asks Paystack to try again while there is no answer, but not for one Recall never heard of", async () => {
    recall({ "payments/check": [200, { state: "pending", days: 30 }] });
    expect(await settleRecallPass(reference)).toBe(false);
    recall({ "payments/check": [500, {}] });
    expect(await settleRecallPass(reference)).toBe(false);
    recall({ "payments/check": [404, { code: "GONE", message: "That payment is not here." }] });
    expect(await settleRecallPass(reference)).toBe(true);
    expect(state.mails).toEqual([]);
  });
  it("counts as settled even when the email cannot be written", async () => {
    recall({ "payments/check": [200, { state: "paid", days: 30 }], "payments/untold": [500, {}] });
    expect(await settleRecallPass(reference)).toBe(true);
  });
  it("asks Recall once a day to send what is due, and says so when Recall is away", async () => {
    recall({ "emails/send-due": [200, { sent: 4 }] });
    expect(await sendRecallEmails()).toBe(4);
    recall({ "emails/send-due": [500, {}] });
    await expect(sendRecallEmails()).rejects.toThrow("Recall had a problem");
  });
  it("sends nothing when nothing new was sold", async () => {
    recall({ "payments/untold": [200, []] });
    expect(await tellAboutPasses()).toBe(0);
  });
});
