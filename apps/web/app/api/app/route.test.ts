import { beforeEach, describe, expect, it, vi } from "vitest";
import { installs } from "@/lib/store";

const limit = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/ratelimit", () => ({ allowInstallReport: async () => limit.ok, clientIp: () => "203.0.113.9" }));
const { POST } = await import("./route");

const post = (body: unknown) =>
  POST(new Request("https://dosinex.example/api/app", { method: "POST", body: JSON.stringify(body) }));
const phone = { id: "7c1f1a58-53a0-4b3e-9f55-0f5a3f0a1c11", device: "iphone" };

beforeEach(() => void (limit.ok = true));

describe("POST /api/app", () => {
  it("counts a device once, however often it says so", async () => {
    expect((await post(phone)).status).toBe(204);
    expect((await Promise.all([post(phone), post(phone)])).map((r) => r.status)).toEqual([204, 204]);
    await post({ id: "0d6f7f4e-2f0f-4a37-8ac5-3a9a6f0b2d22", device: "android" });
    expect(await installs().count()).toEqual({ iphone: 1, android: 1, computer: 0, week: 2 });
  });
  it("refuses anything else, and a crowd from one address", async () => {
    for (const bad of [null, {}, { ...phone, id: "1" }, { ...phone, device: "fridge" }])
      expect((await post(bad)).status).toBe(400);
    limit.ok = false;
    expect((await post(phone)).status).toBe(429);
    expect(await installs().count()).toEqual({ iphone: 0, android: 0, computer: 0, week: 0 });
  });
});
