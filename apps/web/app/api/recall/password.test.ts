import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "s".repeat(40);
const state = vi.hoisted(() => ({ env: {} as Record<string, string>, later: [] as (() => unknown)[] }));
const ask = vi.hoisted(() => vi.fn(async () => undefined));
const reset = vi.hoisted(() => vi.fn());
const notice = vi.hoisted(() => vi.fn());
vi.mock("next/server", async (real) => ({
  ...(await real<object>()),
  after: (job: () => unknown) => void state.later.push(job),
}));
vi.mock("@/lib/env", () => ({ env: () => state.env, publicSiteUrl: () => new URL("https://dosinex.example") }));
vi.mock("@/lib/password-reset", () => ({ requestPasswordReset: ask, sendPasswordChangedNotice: notice }));
vi.mock("@/lib/credentials", () => ({ resetPasswordOnRecall: reset, getCredentials: async () => null }));
vi.mock("@/lib/accounts", () => ({ getUserRecord: async () => null }));
vi.mock("@/lib/store", () => ({ credentialKv: () => ({}), credentialStore: () => ({}) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/ratelimit", () => ({ allowResetRequest: async () => true }));
const forgot = await import("./forgot/route");
const choose = await import("./new-password/route");

const note = (aud: string) => {
  const iat = Math.floor(Date.now() / 1000);
  const body = Buffer.from(JSON.stringify({ aud, sub: "ada@example.com", iat, exp: iat + 60 })).toString("base64url");
  return `${body}.${createHmac("sha256", SECRET).update(body).digest("base64url")}`;
};
const asks = (token?: string) =>
  forgot.POST(
    new Request("https://dosinex.example/api/recall/forgot", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
const chooses = (body: unknown) =>
  choose.POST(
    new Request("https://dosinex.example/api/recall/new-password", { method: "POST", body: JSON.stringify(body) }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  state.later = [];
  state.env = { RECALL_URL: "https://recall.example", RECALL_SHARED_SECRET: SECRET };
});

describe("a password forgotten on Recall", () => {
  it("emails a link to Recall's page, after answering", async () => {
    expect((await asks(note("recall-forgot"))).status).toBe(202);
    expect(ask).not.toHaveBeenCalled();
    await Promise.all(state.later.map((job) => job()));
    expect(ask).toHaveBeenCalledWith("ada@example.com", expect.objectContaining({ recall: "https://recall.example" }));
  });
  it("takes only Recall's note for exactly this", async () => {
    for (const bad of [undefined, "x.y", note("dosinex-recall"), note("recall-handoff")])
      expect((await asks(bad)).status).toBe(401);
    expect(state.later).toEqual([]);
  });
  it("is not there until Recall is connected", async () => {
    state.env = {};
    expect((await asks(note("recall-forgot"))).status).toBe(404);
  });
});

describe("the new password", () => {
  const good = { token: "t".repeat(43), password: "a long enough password 7" };
  it("is saved, and its owner is told", async () => {
    reset.mockResolvedValue({ ok: true, email: "ada@example.com" });
    expect((await chooses(good)).status).toBe(204);
    expect(reset).toHaveBeenCalledWith(good.token, good.password);
    await Promise.all(state.later.map((job) => job()));
    expect(notice).toHaveBeenCalledWith("ada@example.com", expect.not.objectContaining({ recall: expect.anything() }));
  });
  it("says it was the Recall password when only that one changed", async () => {
    reset.mockResolvedValue({ ok: true, email: "ada@example.com", recallOnly: true });
    await chooses(good);
    await Promise.all(state.later.map((job) => job()));
    expect(notice).toHaveBeenCalledWith(
      "ada@example.com",
      expect.objectContaining({ recall: "https://recall.example" }),
    );
  });
  it("is refused with a used or old link, and tells nobody", async () => {
    reset.mockResolvedValue({ ok: false, reason: "INVALID_TOKEN" });
    expect((await chooses(good)).status).toBe(410);
    expect(state.later).toEqual([]);
  });
  it("is refused when too short or unreadable, without using up the link", async () => {
    for (const bad of [null, {}, { ...good, password: "short" }, { ...good, token: "" }])
      expect((await chooses(bad)).status).toBe(400);
    expect(reset).not.toHaveBeenCalled();
  });
});
