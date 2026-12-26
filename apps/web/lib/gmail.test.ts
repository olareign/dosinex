import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  verify: vi.fn(),
  sendMail: vi.fn(),
}));
vi.mock("./env", () => ({ env: () => ({ RESEND_FROM: "Dosinex <no-reply@dosinex.test>", ...state.env }) }));
vi.mock("nodemailer", () => ({
  createTransport: () => ({ verify: state.verify, sendMail: state.sendMail, close: () => undefined }),
}));
const { gmailReason, gmailSetup, sendByGmail } = await import("./gmail");

const PASS = "abcd efgh ijkl mnop";
const email = { to: "a@example.test", subject: "S", text: "T", html: "<p>T</p>" };
const reason = () =>
  sendByGmail(email).then(
    () => "sent",
    (e: { reason: string }) => e.reason,
  );

beforeEach(() => {
  state.env = { GMAIL_USER: "backup@gmail.com", GMAIL_APP_PASSWORD: PASS };
  state.verify.mockReset().mockResolvedValue(true);
  state.sendMail.mockReset().mockResolvedValue({});
});

describe("setting up the Gmail backup", () => {
  it("takes the password the way Google shows it", () => {
    expect(gmailSetup()).toEqual({ state: "ready", user: "backup@gmail.com", pass: "abcdefghijklmnop" });
  });
  it("is missing without either, and wrong with half, a normal password or a bad address", () => {
    state.env = {};
    expect(gmailSetup().state).toBe("missing");
    for (const env of [
      { GMAIL_USER: "backup@gmail.com" },
      { GMAIL_APP_PASSWORD: PASS },
      { GMAIL_USER: "backup@gmail.com", GMAIL_APP_PASSWORD: "MyPassword123!" },
      { GMAIL_USER: "a@gmail.com, b@gmail.com", GMAIL_APP_PASSWORD: PASS },
    ]) {
      state.env = env;
      expect(gmailSetup().state).toBe("wrong");
    }
  });
});

describe("sending by Gmail", () => {
  it("sends from the Gmail address under our name, and replies go where they should", async () => {
    state.env.SUPPORT_EMAIL = "support@dosinex.test";
    await sendByGmail(email);
    expect(state.sendMail.mock.calls[0][0]).toMatchObject({
      from: { name: "Dosinex", address: "backup@gmail.com" },
      to: { address: "a@example.test" },
      replyTo: "support@dosinex.test",
    });
    await sendByGmail({ ...email, replyTo: "visitor@example.test" });
    expect(state.sendMail.mock.calls[1][0].replyTo).toBe("visitor@example.test");
  });
  it("knows a full day, a wrong password and a refused address apart", async () => {
    state.verify.mockRejectedValueOnce({ code: "EAUTH", responseCode: 535 });
    expect(await reason()).toBe("gmail_login");
    state.sendMail.mockRejectedValueOnce({
      responseCode: 550,
      response: "550-5.4.5 Daily user sending limit exceeded",
    });
    expect(await reason()).toBe("limit");
    state.sendMail.mockRejectedValueOnce({ responseCode: 550, response: "550 5.1.1 no such user" });
    expect(await reason()).toBe("refused");
  });
  it("only says an email did not go when that is certain", async () => {
    // The library gives a dropped connection the same name before and after Gmail has the email.
    const dropped = { code: "ECONNECTION", command: "CONN" };
    state.verify.mockRejectedValueOnce(dropped);
    expect(await reason()).toBe("limit");
    expect(state.sendMail).not.toHaveBeenCalled();
    state.sendMail.mockRejectedValueOnce(dropped);
    expect(await reason()).toBe("no_answer");
    expect(gmailReason({ code: "ETIMEDOUT" }, true)).toBe("no_answer");
  });
  it("never puts the address or password in the error", async () => {
    state.verify.mockRejectedValueOnce({ code: "EAUTH", responseCode: 535, response: "535 backup@gmail.com" });
    const err = String(await sendByGmail(email).catch((e: unknown) => e));
    expect(err).not.toContain("backup@");
    expect(err).not.toContain("abcd");
  });
});
