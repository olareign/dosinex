import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { DEFAULT_RECALL_SETTINGS as SHIPPED } from "@dosinex/recall/admin";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadEnv } from "../config/config.js";
import { type Caller, type Harness, SECRETS, startApp } from "../testing/harness.js";
import { R2Store, tryStore } from "./store.js";
import { VideosService } from "./videos.service.js";

/* The real adapter against a stand-in for R2, so what leaves this server is checked too. */
const SECRET = "a-secret-storage-key";
const files = new Map<string, Buffer>();
let bucket: Server;
let down = false;
let env: Record<string, string>;
let h: Harness;
let ada: Caller;
let ben: Caller;

beforeAll(async () => {
  bucket = createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url!, "http://x");
    const parts: Buffer[] = [];
    req.on("data", (d) => parts.push(d));
    req.on("end", () => {
      if (down) return res.writeHead(400).end();
      if (!searchParams.get("X-Amz-Signature") && !req.headers.authorization) return res.writeHead(403).end();
      if (req.method === "PUT") files.set(pathname, Buffer.concat(parts));
      if (req.method === "DELETE") files.delete(pathname);
      if (req.method === "PUT" || req.method === "DELETE") return res.writeHead(200).end();
      const file = files.get(pathname);
      if (!file) return res.writeHead(404).end();
      res.writeHead(200, { "Content-Length": file.length }).end(req.method === "HEAD" ? undefined : file);
    });
  }).listen(0, "127.0.0.1");
  await new Promise((done) => bucket.once("listening", done));
  env = {
    R2_ENDPOINT: `http://127.0.0.1:${(bucket.address() as AddressInfo).port}`,
    R2_BUCKET: "videos-test",
    R2_ACCESS_KEY_ID: "an-id",
    R2_SECRET_ACCESS_KEY: SECRET,
  };
  h = await startApp({ env });
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
});
afterAll(async () => {
  await h.close();
  bucket.close();
});
beforeEach(async () => {
  down = false;
  await h.db.system(async (q) => {
    await q.query("delete from videos");
    await q.query("delete from video_trash");
    await q.query("delete from settings");
  });
  files.clear();
});

const film = Buffer.from("a very short film");
const about = (over: object = {}) => ({
  key: crypto.randomUUID(),
  title: "Hello to Harbour Pay",
  seconds: 12.4,
  bytes: film.length,
  type: "video/mp4",
  ...over,
});
const send = (to: string, data = film) =>
  fetch(to, { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: data });
const keep = async (who: Caller, over: object = {}) => {
  const { body } = await who.post("/v1/videos", about(over));
  await send(body.upload);
  return (await who.post(`/v1/videos/${body.video.id}/arrived`)).body;
};
const tidy = () => h.app.get(VideosService).tidy();
const save = async (over: object) => {
  const { version } = (await h.admin().get("/v1/admin/settings")).body;
  expect((await h.admin().put("/v1/admin/settings", { settings: { ...SHIPPED, ...over }, version })).status).toBe(200);
};

describe("keeping a video online", () => {
  it("takes the file straight to storage, and lists it only once it has arrived", async () => {
    const input = about();
    const { status, body } = await ada.post("/v1/videos", input);
    expect(status).toBe(201);
    const to = new URL(body.upload);
    expect(to.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(to.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(JSON.stringify(body)).not.toContain(SECRET);
    expect((await ada.get("/v1/videos")).body).toEqual({ items: [], most: 20 });

    // Saying it arrived when it did not changes nothing.
    expect((await ada.post(`/v1/videos/${body.video.id}/arrived`)).body.code).toBe("NOT_ARRIVED");
    expect((await send(body.upload)).status).toBe(200);
    expect((await ada.post(`/v1/videos/${body.video.id}/arrived`)).status).toBe(200);
    expect((await ada.get("/v1/videos")).body.items).toMatchObject([
      { key: input.key, title: "Hello to Harbour Pay", bytes: film.length },
    ]);
    // Asking again, or saying so again, ends the same way.
    expect((await ada.post(`/v1/videos/${body.video.id}/arrived`)).status).toBe(200);
    expect((await ada.post("/v1/videos", input)).body).toMatchObject({ upload: null, video: { id: body.video.id } });
  });
  it("refuses half a file", async () => {
    const { body } = await ada.post("/v1/videos", about());
    await send(body.upload, film.subarray(0, 4));
    expect((await ada.post(`/v1/videos/${body.video.id}/arrived`)).body.code).toBe("NOT_ARRIVED");
  });
  it("carries on with the same video after a lost connection, even when asked twice at once", async () => {
    const input = about();
    const two = await Promise.all([ada.post("/v1/videos", input), ada.post("/v1/videos", input)]);
    expect(two[0].body.video.id).toBe(two[1].body.video.id);
    // A changed file under the same id starts again.
    const other = await ada.post("/v1/videos", { ...input, bytes: 5 });
    expect(other.body.video.id).not.toBe(two[0].body.video.id);
  });
  it.each([
    ["too big", { bytes: 150_000_001 }],
    ["empty", { bytes: 0 }],
    ["not a video", { type: "text/html" }],
    ["without a title", { title: " " }],
  ])("refuses one that is %s", async (_, over) => {
    expect((await ada.post("/v1/videos", about(over))).status).toBe(400);
  });
  it("opens for an hour, as a video, under its own name", async () => {
    const v = await keep(ada, { title: 'Ada "Obi"\r\n/ hello' });
    const { watch, download } = (await ada.get(`/v1/videos/${v.id}/open`)).body;
    expect(Buffer.from(await (await fetch(watch)).arrayBuffer())).toEqual(film);
    expect(new URL(watch).searchParams.get("X-Amz-Expires")).toBe("3600");
    const named = new URL(download).searchParams;
    expect(named.get("response-content-type")).toBe("video/mp4");
    expect(named.get("response-content-disposition")).toBe(
      `attachment; filename="video"; filename*=UTF-8''Ada%20Obi%20hello.mp4`,
    );
  });
  it("says so when storage does not answer", async () => {
    const { body } = await ada.post("/v1/videos", about());
    down = true;
    const r = await ada.post(`/v1/videos/${body.video.id}/arrived`);
    expect([r.status, r.body.code]).toEqual([502, "AWAY"]);
  });
});

describe("whose video it is", () => {
  it("is closed to anyone else and anyone not signed in", async () => {
    const v = await keep(ada);
    expect((await ben.get("/v1/videos")).body.items).toEqual([]);
    expect((await ben.get(`/v1/videos/${v.id}/open`)).status).toBe(404);
    expect((await ben.post(`/v1/videos/${v.id}/arrived`)).status).toBe(404);
    await ben.del(`/v1/videos/${v.id}`);
    expect((await ada.get("/v1/videos")).body.items).toHaveLength(1);
    const nobody = h.as(null);
    expect((await nobody.get("/v1/videos")).status).toBe(401);
    expect((await nobody.post("/v1/videos", about())).status).toBe(401);
    expect((await nobody.get(`/v1/videos/${v.id}/open`)).status).toBe(401);
  });
  it("stays out of the demo, which reaches nothing outside", async () => {
    const demo = h.as((await h.as(null).post("/v1/auth/demo")).body.token);
    expect((await demo.get("/v1/me")).body.online).toBe(false);
    expect((await demo.post("/v1/videos", about())).body.code).toBe("PAUSED");
    expect(files.size).toBe(0);
  });
});

describe("limits and switches", () => {
  it("stops at the number an admin set, also for two at once, and frees a place when one goes", async () => {
    await save({ onlineVideos: 1 });
    const two = await Promise.all([ada.post("/v1/videos", about()), ada.post("/v1/videos", about())]);
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
    const made = two.find((r) => r.status === 201)!.body.video.id;
    await ada.del(`/v1/videos/${made}`);
    expect((await ada.post("/v1/videos", about())).status).toBe(201);
    // One person's videos never use another's places.
    expect((await ben.post("/v1/videos", about())).status).toBe(201);
  });
  it("keeps what is there when an admin pauses it", async () => {
    const v = await keep(ada);
    expect((await ada.get("/v1/me")).body.online).toBe(true);
    await save({ features: { ...SHIPPED.features, online: false } });
    expect((await ada.get("/v1/me")).body.online).toBe(false);
    expect((await ada.post("/v1/videos", about())).body.code).toBe("PAUSED");
    expect((await ada.get(`/v1/videos/${v.id}/open`)).status).toBe(200);
  });
  it("needs a pass while passes are on sale, and old copies still open without one", async () => {
    await save({ who: "anyone" });
    const cara = await h.signIn("cara@example.com");
    const v = await keep(cara);
    await save({ who: "anyone", features: { ...SHIPPED.features, passes: true } });
    expect((await cara.post("/v1/videos", about())).body.code).toBe("NEED_PASS");
    expect((await cara.get(`/v1/videos/${v.id}/open`)).status).toBe(200);
  });
});

describe("deleting", () => {
  it("removes the file, however the record went", async () => {
    await save({ who: "anyone" });
    const dan = await h.signIn("dan@example.com");
    await keep(dan);
    await keep(dan);
    const v = await keep(ada);
    expect(files.size).toBe(3);
    // Closing an account takes every record with it.
    expect((await dan.del("/v1/me")).status).toBe(204);
    await tidy();
    expect([...files.keys()]).toEqual([expect.stringContaining(v.id)]);
    await ada.del(`/v1/videos/${v.id}`);
    await tidy();
    expect(files.size).toBe(0);
  });
  it("tries again later when storage was away", async () => {
    const v = await keep(ada);
    down = true;
    await ada.del(`/v1/videos/${v.id}`);
    await expect(tidy()).rejects.toThrow("storage answered 400");
    expect(files.size).toBe(1);
    down = false;
    await tidy();
    expect(files.size).toBe(0);
    expect(await tidy()).toBe(0);
  });
  it("lets go of one that never arrived, but only once its address has run out", async () => {
    const { body } = await ada.post("/v1/videos", about());
    await h.db.system((q) => q.query("update videos set created_at = now() - interval '2 days'"));
    expect(await tidy()).toBe(0);
    expect((await ada.post(`/v1/videos/${body.video.id}/arrived`)).status).toBe(404);
    await h.db.system((q) => q.query("update video_trash set remove_after = now()"));
    expect(await tidy()).toBe(1);
  });
});

describe("what an admin sees and does", () => {
  it("counts and sizes only, and can delete one person's videos", async () => {
    await keep(ada);
    const mine = await keep(ben);
    const admin = h.admin();
    const { id } = (await admin.get("/v1/admin/people?search=ada%40example.com")).body.items[0];
    const seen = (await admin.get(`/v1/admin/people/${id}`)).body;
    expect(seen.onlineVideos).toEqual({ count: 1, bytes: film.length });
    expect(JSON.stringify(seen)).not.toContain("Harbour");
    expect((await admin.get("/v1/admin/summary")).body.storage).toEqual({
      ready: true,
      videos: 2,
      bytes: film.length * 2,
    });
    expect((await ada.post(`/v1/admin/people/${id}/videos/clear`)).status).toBe(401);
    expect((await admin.post(`/v1/admin/people/${id}/videos/clear`)).body.onlineVideos.count).toBe(0);
    await tidy();
    expect([...files.keys()]).toEqual([expect.stringContaining(mine.id)]);
  });
});

describe("setting it up", () => {
  const base = {
    DATABASE_URL: "pglite:memory",
    RECALL_WEB_SECRET: SECRETS.web,
    DOSINEX_SHARED_SECRET: SECRETS.shared,
    DOSINEX_API_URL: "http://dosinex.test",
  };
  it("needs all four settings or none", () => {
    expect(R2Store.from(loadEnv(base))).toBeNull();
    expect(R2Store.from(loadEnv({ ...base, ...env }))).not.toBeNull();
    expect(() => loadEnv({ ...base, R2_BUCKET: "videos-test" })).toThrow(/R2_SECRET_ACCESS_KEY: is missing/);
  });
  it("tries storage at start-up, leaves nothing behind, and reports a wrong key", async () => {
    const store = R2Store.from(loadEnv({ ...base, ...env }))!;
    await tryStore(store);
    expect(files.size).toBe(0);
    down = true;
    await expect(tryStore(store)).rejects.toThrow("storage answered 400 to PUT");
  });
});
