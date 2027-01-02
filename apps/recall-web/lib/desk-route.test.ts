import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ passOn: sent }));
const { GET, POST, PUT } = await import("@/app/api/desk/[...path]/route");

const ID = "00000000-0000-4000-8000-000000000001";
const ask = (
  path: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = { "x-recall-desktop": "1" },
) =>
  [
    new Request(`http://localhost/api/desk/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ path: path.split("/") }) },
  ] as const;
beforeEach(() => sent.mockReset().mockResolvedValue(Response.json({})));

describe("the desktop card's way to Recall", () => {
  const call = { key: "a-long-key", title: "Platform engineer", cvId: ID };
  it("starts a call only with a CV and a role", async () => {
    for (const [body, code] of [
      [{ ...call, cvId: null }, "NEED_CV"],
      [{ ...call, title: "  " }, "NEED_ROLE"],
    ] as const) {
      const r = await POST(...ask("calls", "POST", body));
      expect(r.status).toBe(400);
      expect((await r.json()).code).toBe(code);
    }
    expect(sent).not.toHaveBeenCalled();
    await POST(...ask("calls", "POST", call));
    expect(sent.mock.lastCall![0]).toBe("/v1/calls");
    expect(sent.mock.lastCall![1].body).toMatchObject({
      title: "Platform engineer",
      cvId: ID,
      allowed: true,
      sample: false,
    });
  });
  it("keeps the last details and asks for topics", async () => {
    await GET(...ask("cvs/details", "GET"));
    await PUT(...ask("cvs/details", "PUT", { role: "Baker" }));
    expect(sent.mock.lastCall).toMatchObject(["/v1/cvs/details", { method: "PUT", body: { role: "Baker" } }, []]);
    await POST(...ask(`cvs/${ID}/topics`, "POST", { job: "Bread" }));
    expect(sent.mock.lastCall![0]).toBe(`/v1/cvs/${ID}/topics`);
  });
  it("answers only the app, and only what it knows", async () => {
    expect((await GET(...ask("cvs/details", "GET", undefined, {}))).status).toBe(403);
    expect(
      (await GET(...ask("cvs/details", "GET", undefined, { "x-recall-desktop": "1", "sec-fetch-site": "cross-site" })))
        .status,
    ).toBe(403);
    expect((await PUT(...ask("me", "PUT", {}))).status).toBe(404);
    expect(sent).not.toHaveBeenCalled();
  });
});
