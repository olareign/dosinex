import { describe, expect, it } from "vitest";
import { isLive, isSecret } from "./track";

describe("where visits are counted", () => {
  it.each(["dosinex.com", "www.dosinex.com", "ada-obi.dosinex.com"])("counts %s", (host) => {
    expect(isLive(host)).toBe(true);
  });
  it.each([
    "recall.dosinex.com",
    "staging.dosinex.com",
    "x-staging.dosinex.com",
    "localhost",
    "a.vercel.app",
    "dosinex.com.evil.io",
  ])("leaves out %s", (host) => {
    expect(isLive(host)).toBe(false);
  });
  it.each(["/admin", "/admin/users", "/assess/abc", "/reset-password"])("keeps %s from Google", (path) => {
    expect(isSecret(path)).toBe(true);
  });
  it.each(["/", "/pricing", "/assessor", "/dashboard/billing", "/signup"])("counts %s", (path) => {
    expect(isSecret(path)).toBe(false);
  });
});
