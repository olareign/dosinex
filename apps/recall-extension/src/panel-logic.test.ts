import { UNPACKED_EXTENSION_ID, ApproveExtension, type ExtensionCue } from "@dosinex/recall/extension";
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { manifest } from "../manifest";
import { findCues, readCues } from "./api";
import { shortcut, shortcutPage } from "./shortcut";
import { browserName, readReturn, signIn } from "./sign-in";
import { siteOf } from "./site";

vi.stubGlobal("__RECALL_URL__", "https://recall.test");
const HOME = `https://${UNPACKED_EXTENSION_ID}.chromiumapp.org/recall`;
const local: Record<string, unknown> = {};
const launch = vi.fn<(o: { url: string }) => Promise<string | undefined>>();
const getAll = vi.fn();
const fetchMock = vi.fn();
vi.stubGlobal("chrome", {
  runtime: { id: UNPACKED_EXTENSION_ID },
  identity: { launchWebAuthFlow: launch, getRedirectURL: () => HOME },
  commands: { getAll },
  storage: { local: { set: async (v: object) => void Object.assign(local, v) } },
});
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.clearAllMocks();
  delete local.link;
});

describe("the manifest", () => {
  const m = manifest("https://recall.test", "1.0.0", false);
  it("asks for no website, and lets only Recall's own page speak to it", () => {
    expect(m.permissions).toEqual(["sidePanel", "storage", "identity", "activeTab", "tabCapture", "scripting"]);
    for (const never of ["host_permissions", "optional_host_permissions", "content_scripts"])
      expect(m).not.toHaveProperty(never);
    expect(m.externally_connectable).toEqual({ matches: ["https://recall.test/*"] });
  });
  it("has the id Recall allows, and leaves the key out for a store", () => {
    const hex = createHash("sha256").update(Buffer.from(m.key!, "base64")).digest("hex").slice(0, 32);
    expect(hex.replace(/./g, (c) => String.fromCharCode(97 + parseInt(c, 16)))).toBe(UNPACKED_EXTENSION_ID);
    expect(manifest("https://recall.test", "1.0.0", true)).not.toHaveProperty("key");
  });
  it("may reach Recall and nowhere else", () =>
    expect(m.content_security_policy.extension_pages).toContain("connect-src https://recall.test;"));
});

describe("which site this is", () => {
  it.each([
    [{ url: "https://meet.example.com/abc?x=1" }, { kind: "site", host: "meet.example.com" }],
    [{ url: "chrome://newtab/" }, { kind: "none" }],
    [{ url: "file:///a.pdf" }, { kind: "none" }],
    // The browser gives no address after a tab moves to another site, so cues stay closed until Recall is opened there.
    [{}, { kind: "unknown" }],
    [{ id: 1, url: "" }, { kind: "unknown" }],
    [{ id: 2 }, { kind: "none" }],
    [{ url: "not an address" }, { kind: "unknown" }],
    [undefined, { kind: "unknown" }],
  ])("%j, when the browser kept back tab 2", (tab, site) => expect(siteOf(tab, 2)).toEqual(site));
});

describe("the shortcut", () => {
  it("is said in words, and is empty when something else has the keys", async () => {
    getAll.mockResolvedValue([{ name: "_execute_action", shortcut: "⌥⇧X" }]);
    expect(await shortcut()).toBe("Option+Shift+X");
    getAll.mockResolvedValue([{ name: "_execute_action", shortcut: "" }]);
    expect(await shortcut()).toBe("");
    getAll.mockResolvedValue([]);
    expect(await shortcut()).toBe("");
  });
  it("is changed on each browser's own page", () => {
    expect(shortcutPage("… Chrome/140 Safari/537.36 Edg/140")).toBe("edge://extensions/shortcuts");
    expect(shortcutPage("… Chrome/140 Safari/537.36")).toBe("chrome://extensions/shortcuts");
  });
});

describe("signing in", () => {
  const answer = (change: (u: URL, sent: URL) => void) =>
    launch.mockImplementation(async ({ url }) => {
      const back = new URL(HOME);
      change(back, new URL(url));
      return back.href;
    });
  const good = (u: URL, sent: URL) => {
    u.searchParams.set("code", "c".repeat(43));
    u.searchParams.set("state", sent.searchParams.get("state")!);
  };

  it("sends a well-formed ask, then proves it is the one that asked", async () => {
    answer(good);
    fetchMock.mockResolvedValue(Response.json({ token: "t".repeat(43), expiresAt: "2027-01-01T00:00:00.000Z" }));
    expect(await signIn()).toEqual({ ok: true });
    const asked = Object.fromEntries(new URL(launch.mock.calls[0]![0].url).searchParams);
    expect(ApproveExtension.safeParse(asked).success).toBe(true);
    const sent = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(createHash("sha256").update(sent.verifier).digest("base64url")).toBe(asked.challenge);
    expect(local.link).toEqual({ token: "t".repeat(43), expiresAt: "2027-01-01T00:00:00.000Z" });
  });
  it("refuses an answer to another ask", async () => {
    answer((u, sent) => (good(u, sent), u.searchParams.set("state", "x".repeat(43))));
    expect(await signIn()).toMatchObject({ ok: false, message: expect.stringContaining("did not finish") });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("takes Not now, or a closed window, as a choice", async () => {
    answer((u, sent) => {
      u.searchParams.set("error", "denied");
      u.searchParams.set("state", sent.searchParams.get("state")!);
    });
    const left = { ok: false, message: "You are not signed in. Nothing was shared." };
    expect(await signIn()).toEqual(left);
    launch.mockRejectedValue(new Error("The user did not approve access."));
    expect(await signIn()).toEqual(left);
    launch.mockRejectedValue(new Error("Authorization page could not be loaded."));
    expect(await signIn()).toMatchObject({ message: expect.stringContaining("Check your connection") });
    expect(local.link).toBeUndefined();
  });
  it("keeps nothing when the code is refused", async () => {
    answer(good);
    fetchMock.mockResolvedValue(Response.json({ code: "ASK_AGAIN", message: "x" }, { status: 401 }));
    expect(await signIn()).toMatchObject({ ok: false });
    expect(local.link).toBeUndefined();
  });
  it("reads only its own return address", () =>
    expect(readReturn(`https://evil.example/recall?code=1&state=s`, HOME, "s")).toEqual({ left: false }));
  it("names the browser for the Account page", () => {
    expect(browserName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/140")).toBe("Chrome on Mac");
    expect(browserName("Mozilla/5.0 (Windows NT 10.0) Chrome/140 Edg/140")).toBe("Edge on Windows");
  });
});

describe("reading cues", () => {
  const cue: ExtensionCue = {
    id: "1",
    title: "The night payouts ran twice",
    question: "Tell me about a failure",
    basis: "memory",
    cards: [{ label: "Say first", words: "Stopped the queue", details: ["Nothing else went out"] }],
    story: "I added a key.",
  };
  it("finds a story by any of its words, in any order", () => {
    for (const s of ["", "PAYOUTS", "queue failure", "nothing key"]) expect(findCues([cue], s)).toEqual([cue]);
    expect(findCues([cue], "queue zebra")).toEqual([]);
  });
  it("has an answer for every way it can end", async () => {
    const t = "t".repeat(43);
    const paused = { code: "PAUSED", message: "Off." };
    fetchMock.mockResolvedValueOnce(Response.json({ isDemo: false, cues: [cue] }));
    expect(await readCues(t)).toEqual({ ok: true, data: { isDemo: false, cues: [cue] } });
    fetchMock.mockResolvedValueOnce(Response.json({}, { status: 401 }));
    expect(await readCues(t)).toEqual({ ok: false, why: "signed-out" });
    fetchMock.mockResolvedValueOnce(Response.json(paused, { status: 403 }));
    expect(await readCues(t)).toEqual({ ok: false, why: "paused", message: "Off." });
    fetchMock.mockResolvedValueOnce(new Response("<html>gateway", { status: 502 }));
    expect(await readCues(t)).toMatchObject({ why: "away" });
    fetchMock.mockResolvedValueOnce(Response.json({ cues: "nonsense" }));
    expect(await readCues(t)).toMatchObject({ why: "away" });
    vi.stubGlobal("navigator", { onLine: false });
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await readCues(t)).toEqual({ ok: false, why: "offline" });
  });
});
