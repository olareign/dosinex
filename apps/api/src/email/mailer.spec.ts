import { describe, expect, it, vi } from "vitest";
import { createMailer, MailError } from "./mailer.js";

const email = { to: "a@example.com", subject: "Hi", text: "Hello", html: "<p>Hello</p>" };

describe("when Resend's limit is reached", () => {
  const env = { EMAIL_TYPE: "resend", RESEND_API_KEY: "k", RESEND_FROM: "x" } as const;
  const full = () => vi.fn().mockResolvedValue(new Response("{}", { status: 429 }));
  it("keeps the email for later and counts it as handled", async () => {
    const after = { full: vi.fn().mockResolvedValue(undefined), sent: vi.fn() };
    expect(await createMailer(env, full(), after).send({ ...email, key: "recall-1" })).toBe("sent");
    expect(after.full).toHaveBeenCalledWith({ ...email, key: "recall-1" });
    expect(after.sent).not.toHaveBeenCalled();
  });
  it("says it did not go when it cannot be kept, so it is asked for again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const err = await createMailer(env, full(), { full: () => Promise.reject(new Error("db down")) })
      .send(email)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MailError);
    expect((err as MailError).refused).toBe(false);
  });
  it("does not keep an email Resend refused for another reason", async () => {
    const after = { full: vi.fn() };
    const fetchFn = vi.fn().mockResolvedValue(new Response("{}", { status: 403 }));
    await expect(createMailer(env, fetchFn, after).send(email)).rejects.toBeInstanceOf(MailError);
    expect(after.full).not.toHaveBeenCalled();
  });
});

describe("mailer", () => {
  it("sends nothing when off, and says so", async () => {
    const fetchFn = vi.fn();
    expect(await createMailer({ EMAIL_TYPE: "off" }, fetchFn).send(email)).toBe("off");
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it("posts to Resend with the key in the header", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const m = createMailer(
      { EMAIL_TYPE: "resend", RESEND_API_KEY: "k", RESEND_FROM: "Dosinex <no-reply@x.com>" },
      fetchFn,
    );
    expect(await m.send(email)).toBe("sent");
    const [, init] = fetchFn.mock.calls[0];
    expect(init.headers.Authorization).toBe("Bearer k");
    expect(JSON.parse(init.body).to).toBe("a@example.com");
  });
  it("throws a typed error when Resend refuses, without the key", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("{}", { status: 403 }));
    const m = createMailer({ EMAIL_TYPE: "resend", RESEND_API_KEY: "secret-k", RESEND_FROM: "x" }, fetchFn);
    const err = await m.send(email).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MailError);
    expect((err as MailError).status).toBe(403);
    expect(String(err)).not.toContain("secret-k");
  });
});
