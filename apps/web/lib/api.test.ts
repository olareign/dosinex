import { verifyServiceToken } from "@dosinex/shared/service-token";
import { describe, expect, it, vi } from "vitest";

const SECRET = "s".repeat(40);
vi.mock("./env", () => ({ env: () => ({ API_URL: "https://api.dosinex.test", INTERNAL_API_SECRET: SECRET }) }));
const { api, ApiError } = await import("./api");

const answer = (status: number, body?: unknown) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));

describe("api client", () => {
  it("signs the request for the signed-in person and returns the JSON", async () => {
    const f = answer(200, { count: 3 });
    expect(await api<{ count: number }>("Ada@x.com", "v1/me/leads/unread", {}, f)).toEqual({ count: 3 });
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://api.dosinex.test/v1/me/leads/unread");
    const token = (init!.headers as Record<string, string>).Authorization!.replace("Bearer ", "");
    expect(verifyServiceToken(token, SECRET)?.sub).toBe("ada@x.com");
  });
  it("sends query values and a JSON body", async () => {
    const f = answer(204);
    expect(await api("a@x.com", "/v1/x", { method: "POST", body: { a: 1 }, query: { page: 2 } }, f)).toBeUndefined();
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://api.dosinex.test/v1/x?page=2");
    expect(init!.body).toBe('{"a":1}');
  });
  it("throws ApiError with the status, so 404 can be told from an outage", async () => {
    await expect(api("a@x.com", "v1/x", {}, answer(404))).rejects.toMatchObject({ status: 404 });
    const down = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    const err = await api("a@x.com", "v1/x", {}, down).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 502 });
  });
});
