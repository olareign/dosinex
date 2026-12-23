import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ email: null as string | null, recruiter: null as object | null }));
class Redirected extends Error {}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirected(to);
  },
}));
vi.mock("./auth", () => ({ auth: async () => (state.email ? { user: { id: "u1", email: state.email } } : null) }));
vi.mock("./accounts", () => ({ getUserRecord: async () => null }));
vi.mock("./recruiters", () => ({ getRecruiter: async () => state.recruiter }));

const { requireRecruiter } = await import("./session");

beforeEach(() => {
  state.email = "ada@example.com";
  state.recruiter = { email: "ada@example.com", name: "Ada" };
});

describe("requireRecruiter", () => {
  it("lets a recruiter in", async () => {
    await expect(requireRecruiter()).resolves.toMatchObject({ recruiter: { name: "Ada" } });
  });

  it("stops a suspended recruiter on every page and action, and anyone signed out", async () => {
    state.recruiter = { email: "ada@example.com", name: "Ada", suspendedAt: "2026-12-22T10:00:00.000Z" };
    await expect(requireRecruiter()).rejects.toThrow("/suspended");
    state.email = null;
    await expect(requireRecruiter()).rejects.toThrow("/login");
  });
});
