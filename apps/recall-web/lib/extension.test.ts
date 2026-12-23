import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backToConnect, forward, preflight } from "./extension";

const cookies = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ cookies, headers: async () => new Headers() }));

const query = `extension=${"a".repeat(32)}&challenge=${"c".repeat(43)}&state=${"s".repeat(43)}`;

describe("coming back after signing in", () => {
  it("goes only to the approval page with a well-formed ask", () => {
    expect(backToConnect(`/connect-extension?${query}&browser=Chrome+on+Mac`)).toBe(
      `/connect-extension?${query}&browser=Chrome+on+Mac`,
    );
    // Anything extra is dropped rather than carried along.
    expect(backToConnect(`/connect-extension?${query}&next=https://evil.example`)).toBe(
      `/connect-extension?${query}&browser=`,
    );
  });
  it.each([
    undefined,
    null,
    new FormData(),
    "",
    "/home",
    "/connect-extension",
    "/connect-extension?state=x",
    `https://evil.example/connect-extension?${query}`,
    `//evil.example?${query}`,
  ])("ignores %s", (v) => expect(backToConnect(v)).toBeNull());
});

describe("passing the extension's requests on", () => {
  const fetchMock = vi.fn();
  const origin = `chrome-extension://${"b".repeat(32)}`;
  const token = "t".repeat(43);
  const ask = (init: ConstructorParameters<typeof NextRequest>[1] = {}) =>
    new NextRequest("http://localhost/api/extension/cues", init);
  beforeEach(() => {
    vi.stubEnv("RECALL_API_URL", "http://api.test");
    vi.stubEnv("RECALL_WEB_SECRET", "w".repeat(40));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  const sent = () => fetchMock.mock.calls[0]![1] as { headers: Record<string, string>; body?: string };

  it("sends the extension's token, and never the visitor's session", async () => {
    cookies.mockResolvedValue({ get: () => ({ value: "session-of-the-person" }) });
    fetchMock.mockImplementation(async () => Response.json({ cues: [] }));
    const res = await forward(ask({ headers: { origin, authorization: `Bearer ${token}` } }), "/v1/x", "GET");
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe(origin);
    expect(res.headers.get("access-control-allow-credentials")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(sent().headers.Authorization).toBe(`Bearer ${token}`);

    fetchMock.mockClear();
    await forward(ask({ headers: { origin } }), "/v1/x", "GET");
    expect(sent().headers.Authorization).toBeUndefined();
  });

  it("answers no website by name", async () => {
    for (const from of ["https://evil.example", "null", `${origin}.evil.example`, ""])
      expect(preflight(ask({ headers: { origin: from } })).headers.get("access-control-allow-origin")).toBeNull();
    expect(preflight(ask({ headers: { origin } })).headers.get("access-control-allow-methods")).toContain("DELETE");
  });

  it("passes refusals on in the API's words, and says when Recall is away", async () => {
    fetchMock.mockImplementation(async () => Response.json({ code: "PAUSED", message: "Off." }, { status: 403 }));
    const res = await forward(ask({ headers: { origin } }), "/v1/x", "GET");
    expect([res.status, await res.json()]).toEqual([403, { code: "PAUSED", message: "Off." }]);
    fetchMock.mockRejectedValue(new TypeError("down"));
    const away = await forward(ask({ headers: { origin } }), "/v1/x", "GET");
    expect([away.status, (await away.json()).code]).toEqual([502, "AWAY"]);
  });

  it("survives a body that is not JSON, or far too long", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
    for (const body of ["{nope", JSON.stringify({ code: "x".repeat(5000) }), "null"]) {
      fetchMock.mockClear();
      expect((await forward(ask({ method: "POST", body }), "/v1/x", "POST")).status).toBe(204);
      expect(sent().body).toBe("{}");
    }
  });
});
