import { describe, expect, it, vi } from "vitest";
import { createMailer, MailError } from "./mailer.js";

const email = { to: "a@example.com", subject: "Hi", text: "Hello", html: "<p>Hello</p>" };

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
