import { describe, expect, it, vi } from "vitest";
import { UserRecord } from "@/content/schemas";

vi.mock("@/lib/activity", () => ({ recordActivity: async () => {} }));

const { createRecruiter, registerRecruiter } = await import("./recruiters");
const { authenticate, setPassword } = await import("./credentials");
const { recruiters, users } = await import("./store");

const NOW = new Date("2026-11-27T10:00:00.000Z");
const input = { name: "Chi Eze", company: "Brightpath" };

describe("registerRecruiter", () => {
  it("creates the account with a 14-day trial and a working password", async () => {
    expect(await registerRecruiter({ email: "Chi@Example.com", password: "long-enough-pw", input, now: NOW })).toEqual({
      ok: true,
    });
    const r = await recruiters().get("chi@example.com");
    expect(r).toMatchObject({
      name: "Chi Eze",
      company: "Brightpath",
      trialUntil: "2026-12-11T10:00:00.000Z",
      isDemo: false,
    });
    expect(await authenticate("chi@example.com", "long-enough-pw")).toMatchObject({ email: "chi@example.com" });
  });

  it("never takes over an email that already signs in, owns a page or is a recruiter", async () => {
    await setPassword({ email: "taken@example.com", password: "someone-elses", now: NOW });
    expect(await registerRecruiter({ email: "taken@example.com", password: "long-enough-pw", input })).toEqual({
      ok: false,
      reason: "EMAIL_TAKEN",
    });
    expect(await authenticate("taken@example.com", "someone-elses")).not.toBeNull();

    await users().create({
      email: "owner@example.com",
      record: UserRecord.parse({ id: "u1", slug: "owner", role: "engineer", name: "O", createdAt: NOW.toISOString() }),
    });
    expect(await createRecruiter({ email: "owner@example.com", input })).toEqual({ ok: false, reason: "HAS_PAGE" });

    await registerRecruiter({ email: "twice@example.com", password: "long-enough-pw", input });
    expect(await registerRecruiter({ email: "twice@example.com", password: "another-password", input })).toEqual({
      ok: false,
      reason: "EMAIL_TAKEN",
    });
    expect(await authenticate("twice@example.com", "long-enough-pw")).not.toBeNull();
  });

  it("refuses a short password before writing anything", async () => {
    await expect(registerRecruiter({ email: "x@example.com", password: "short", input })).rejects.toThrow();
    expect(await recruiters().get("x@example.com")).toBeNull();
  });
});
