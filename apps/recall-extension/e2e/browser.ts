import {
  type BrowserContext,
  type CDPSession,
  chromium,
  expect,
  type Page,
  test as base,
  type Worker,
} from "@playwright/test";
import { signToken } from "@dosinex/recall/tokens";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const WEB = "http://localhost:3110";
const API = "http://localhost:3117";
const shared = "x".repeat(40);

/** Straight to the test API, as its web server would. */
async function api<T>(method: string, path: string, token: string | null, body?: unknown): Promise<T> {
  const r = await fetch(API + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-recall-web": "e".repeat(40),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} answered ${r.status} ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}
export async function turnExtension(on: boolean) {
  const admin = () => signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: shared });
  const now = await api<{ settings: { features: Record<string, boolean> } }>("GET", "/v1/admin/settings", admin());
  now.settings.features.extension = on;
  await api("PUT", "/v1/admin/settings", admin(), now);
}
let lately = "";
/** Signs in on a Recall page, as the last `person`. The password is the one in recall-web's e2e/door.ts. */
export async function signIn(page: Page) {
  await page.getByLabel("Email").fill(lately);
  await page.getByLabel("Password", { exact: true }).fill("correct horse");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
/** Signs someone in behind the scenes, and saves stories with cues for them. */
export async function person(email: string, stories: { title: string; body: string }[] = []) {
  const state = "s".repeat(32);
  const pass = signToken({ aud: "recall-handoff", sub: email, name: "Ada Obi", state, secret: shared });
  const { token } = await api<{ token: string }>("POST", "/v1/auth/handoff", null, { token: pass, state });
  const had = await api<{ title: string }[]>("GET", "/v1/cues", token);
  for (const s of stories) {
    if (had.some((c) => c.title === s.title)) continue;
    const item = await api<{ id: string }>("POST", "/v1/memory/items", token, { kind: "story", ...s });
    await api("POST", "/v1/cues", token, { itemId: item.id });
  }
  lately = email;
  return {
    token,
    async disconnectAll() {
      for (const l of await api<{ id: string }[]>("GET", "/v1/extension/links", token))
        await api("DELETE", `/v1/extension/links/${l.id}`, token);
    },
  };
}

/**
 * The real side panel. Playwright does not list it among its pages, so this speaks to it over the browser's own
 * debugging channel.
 */
export class SidePanel {
  private next = 0;
  private waiting = new Map<number, (r: { result?: any; error?: { message: string } }) => void>();
  private constructor(
    private readonly cdp: CDPSession,
    private readonly sessionId: string,
  ) {
    cdp.on("Target.receivedMessageFromTarget", (e) => {
      if (e.sessionId !== sessionId) return;
      const m = JSON.parse(e.message) as { id?: number };
      if (m.id !== undefined) this.waiting.get(m.id)?.(m as never);
    });
  }
  static async find(cdp: CDPSession, id: string): Promise<SidePanel> {
    let targetId = "";
    await expect
      .poll(async () => (targetId = await panelTarget(cdp, id)), { message: "the side panel opens" })
      .not.toBe("");
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: false });
    return new SidePanel(cdp, sessionId);
  }
  async send(method: string, params: object = {}): Promise<any> {
    const id = ++this.next;
    const answer = new Promise<{ result?: any; error?: { message: string } }>((r) => this.waiting.set(id, r));
    await this.cdp.send("Target.sendMessageToTarget", {
      sessionId: this.sessionId,
      message: JSON.stringify({ id, method, params }),
    });
    const r = await answer;
    if (r.error) throw new Error(`${method}: ${r.error.message}`);
    return r.result;
  }
  async run<T>(code: string): Promise<T> {
    const r = await this.send("Runtime.evaluate", {
      expression: code,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value as T;
  }
  text = () => this.run<string>(`document.body?.innerText ?? ""`);
  async sees(...words: string[]) {
    for (const w of words) await expect.poll(this.text, { message: `the panel says "${w}"` }).toContain(w);
  }
  async lacks(...words: string[]) {
    const text = await this.text();
    for (const w of words) expect(text).not.toContain(w);
  }
  async tap(name: string) {
    const find = `[...document.querySelectorAll("button, summary")].find((b) => !b.disabled && (b.getAttribute("aria-label") ?? b.innerText).includes(${JSON.stringify(name)}))`;
    await expect.poll(() => this.run<boolean>(`!!${find}`), { message: `the panel has "${name}"` }).toBe(true);
    await this.run(`${find}.click()`);
  }
  async type(text: string) {
    await this.run(`document.querySelector("input").focus(); document.querySelector("input").select()`);
    if (text) await this.send("Input.insertText", { text });
    else await this.run(`document.execCommand("delete")`);
  }
}
async function panelTarget(cdp: CDPSession, id: string): Promise<string> {
  const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{}] } as never);
  return targetInfos.find((t) => t.type === "page" && t.url === `chrome-extension://${id}/panel.html`)?.targetId ?? "";
}

type Loaded = {
  context: BrowserContext;
  cdp: CDPSession;
  id: string;
  worker: Worker;
  /** What the toolbar button or the shortcut does, on this tab. */
  openOn: (page: Page) => Promise<SidePanel>;
  isOpen: () => Promise<boolean>;
};
export const test = base.extend<{ first: string[]; ext: Loaded }>({
  /** Other extensions to install before ours. */
  first: [[], { option: true }],
  ext: async ({ first }, use) => {
    const home = mkdtempSync(join(tmpdir(), "recall-ext-"));
    const context = await chromium.launchPersistentContext(home, {
      channel: "chrome",
      headless: true,
      viewport: null,
      ignoreDefaultArgs: ["--disable-extensions"],
      args: ["--enable-unsafe-extension-debugging", "--window-size=1200,860", "--use-fake-device-for-media-stream"],
    });
    // The browser's own voice comes out of the computer even when the browser is muted.
    await context.addInitScript(() => {
      if ("speechSynthesis" in globalThis) speechSynthesis.speak = () => undefined;
    });
    const cdp = await context.browser()!.newBrowserCDPSession();
    const load = (path: string) =>
      (cdp as unknown as { send: (m: string, p: object) => Promise<{ id: string }> }).send("Extensions.loadUnpacked", {
        path,
      });
    for (const f of first) await load(here(f));
    const { id } = await load(here("../.e2e-dist"));
    const ours = () => context.serviceWorkers().find((w) => w.url().includes(id));
    await expect.poll(() => !!ours()).toBe(true);
    // The welcome page takes the front when it opens, so let it do that before a test begins.
    await expect.poll(() => context.pages().some((p) => p.url().endsWith("/welcome.html"))).toBe(true);
    await use({
      context,
      cdp,
      id,
      worker: ours()!,
      async openOn(page) {
        await page.bringToFront();
        const own = await context.newCDPSession(page);
        const { targetInfo } = await own.send("Target.getTargetInfo");
        const { targetInfos } = await cdp.send("Target.getTargets", { filter: [{}] } as never);
        const tab = targetInfos.find((t) => t.type === "tab" && t.url === targetInfo.url);
        await (cdp as unknown as { send: (m: string, p: object) => Promise<void> }).send("Extensions.triggerAction", {
          id,
          targetId: tab!.targetId,
        });
        return SidePanel.find(cdp, id);
      },
      isOpen: async () => (await panelTarget(cdp, id)) !== "",
    });
    await context.close();
    rmSync(home, { recursive: true, force: true });
  },
});
export { expect };
