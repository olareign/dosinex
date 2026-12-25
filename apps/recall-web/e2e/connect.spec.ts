import { createHash, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { signToken } from "@dosinex/recall/tokens";
import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { test } from "./quiet";

/* A stand-in AI app connects the way real ones do. Switches the feature on for everyone, so it runs last. */

const API = "http://localhost:3117";
const settings = `${API}/v1/admin/settings`;
const headers = () => ({
  Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
});
async function turn(request: APIRequestContext, on: boolean) {
  const now = await (await request.get(settings, { headers: headers() })).json();
  now.settings.features.connect = on;
  expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

let app: Server;
let home: string;
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ request }) => {
  await turn(request, true);
  // The AI app's own pages: one that opens a small window, and the one that window comes back to.
  app = createServer((_req, res) =>
    res
      .writeHead(200, { "Content-Type": "text/html" })
      .end('<p id="o"></p><script>o.textContent = window.opener ? "Opener is there" : "No opener"</script>'),
  );
  await new Promise<void>((done) => app.listen(0, "localhost", done));
  home = `http://localhost:${(app.address() as AddressInfo).port}`;
});
test.afterAll(async ({ request }) => {
  await turn(request, false);
  app.close();
});

async function begin(request: APIRequestContext, name = "Codex") {
  const redirect_uri = `${home}/callback`;
  const { client_id } = await (
    await request.post(`${API}/oauth/register`, { data: { client_name: name, redirect_uris: [redirect_uri] } })
  ).json();
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id,
    redirect_uri,
    response_type: "code",
    state: "s",
    resource: `${API}/mcp`,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const token = async (code: string) =>
    (
      await request.post(`${API}/oauth/token`, {
        form: { grant_type: "authorization_code", client_id, redirect_uri, code, code_verifier: verifier },
      })
    ).json();
  return { url: `${API}/oauth/authorize?${query}`, token };
}
const call = (request: APIRequestContext, token: string, name: string, args = {}) =>
  request.post(`${API}/mcp`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
  });

test("a person allows an app, checks what it sent, and removes it", async ({ page, request }) => {
  await request.get("http://localhost:3118/as?email=dan@example.com");
  const { url, token } = await begin(request);
  await page.goto(home);
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.evaluate((u) => void window.open(u), url)]);

  // Signed out: sign in, and come back to the same question.
  await popup.getByRole("heading", { name: "Sign in to connect your AI app" }).waitFor();
  await popup.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(popup.getByRole("heading", { name: "Allow Codex to send history to Recall?" })).toBeVisible();
  await expect(popup.getByText("dan@example.com")).toBeVisible();
  await expect(popup.getByText("It cannot read your memory, answers or cues")).toBeVisible();
  await expect(popup.getByText("an app on this computer")).toBeVisible();
  for (const width of [390, 768, 1280]) {
    await popup.setViewportSize({ width, height: 844 });
    expect(await fits(popup)).toBe(true);
  }
  await popup.getByRole("button", { name: "Allow Codex" }).click();
  await popup.waitForURL(`${home}/callback?**`);
  // The window that asked is still reachable, so an app that waits for this one hears the answer.
  await expect(popup.getByText("Opener is there")).toBeVisible();
  const { access_token } = await token(new URL(popup.url()).searchParams.get("code")!);

  const text =
    "## 1. Work history\n### Engineer at Copper Lane\nBuilt the order service.\n\n## 4. Decisions and problems\n### Payouts ran twice\nI added a lock and a test, and it never came back.";
  const sent = await call(request, access_token, "submit_career_memory", { text });
  expect(await sent.text()).toContain("Nothing is used until the person has checked it");

  await popup.goto("http://localhost:3110/memory?state=waiting");
  await expect(async () => {
    await popup.reload();
    await expect(
      popup
        .getByText("From Codex")
        .or(popup.getByText(/^Codex\./))
        .first(),
    ).toBeVisible({ timeout: 1500 });
  }).toPass();

  await popup.goto("http://localhost:3110/account");
  const apps = popup.getByRole("list", { name: "Connected apps" });
  await expect(apps.getByText("Last used Today")).toBeVisible();
  await expect(apps.getByText(/It sent [1-9]\d* items?/)).toBeVisible();
  await popup.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await popup.getByRole("button", { name: "Update my history from Codex" }).click();
  expect(await popup.evaluate(() => navigator.clipboard.readText())).toContain("Update my career history in Recall");
  for (const guide of ["ChatGPT", "Codex", "Claude"]) {
    await popup.getByRole("radio", { name: guide }).click();
    for (const width of [390, 768, 1280]) {
      await popup.setViewportSize({ width, height: 844 });
      expect(await fits(popup)).toBe(true);
    }
  }
  await expect(popup.getByText(`${API}/mcp`, { exact: true })).toBeVisible();

  // Removing asks first, and starts on Cancel.
  await apps.getByRole("button", { name: "Remove Codex" }).click();
  await expect(popup.getByRole("button", { name: "Cancel" })).toBeFocused();
  await popup.getByRole("button", { name: "Cancel" }).click();
  expect((await call(request, access_token, "get_career_guide")).status()).toBe(200);
  await apps.getByRole("button", { name: "Remove Codex" }).click();
  await popup.getByRole("button", { name: "Remove it" }).click();
  await expect(popup.getByText("Codex is removed")).toBeVisible();
  await expect(apps).toBeHidden();
  expect((await call(request, access_token, "get_career_guide")).status()).toBe(401);
});

test("saying no connects nothing, and an old link says so", async ({ page, request }) => {
  await request.get("http://localhost:3118/as?email=dan@example.com");
  const { url } = await begin(request);
  await page.goto(url);
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await page.getByRole("button", { name: "Do not allow" }).click();
  await page.waitForURL(/error=access_denied/);
  await page.goto("http://localhost:3110/connect?problem=1");
  await expect(page.getByRole("heading", { name: "This did not connect" })).toBeVisible();
  await page.goto(`http://localhost:3110/connect?ask=${"a".repeat(43)}`);
  await expect(page.getByText("Start again from your AI app")).toBeVisible();
  await page.getByRole("link", { name: "Open Recall" }).click();
  await expect(page.getByRole("list", { name: "Connected apps" })).toBeHidden();
  // Speaking needs a page cut off from other sites, so leaving the approval page must bring that back.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
});

test("the demo shows connected apps, and can never be connected", async ({ page, request }) => {
  await page.goto("http://localhost:3110/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/home/);
  await page.goto("http://localhost:3110/account");
  await expect(page.getByRole("button", { name: "Remove Claude" })).toBeVisible();
  await expect(page.getByText("The demo cannot be connected.")).toBeVisible();
  await expect(page.getByRole("button", { name: /my history from Claude/ })).toBeDisabled();
  await page.goto("http://localhost:3110/memory/add");
  await expect(page.getByRole("link", { name: "Connect an AI app" })).toBeVisible();
  await page.goto((await begin(request)).url);
  await expect(page.getByRole("heading", { name: "The demo cannot be connected" })).toBeVisible();
});

test("while it is switched off, Account says so and nothing answers", async ({ page, request }) => {
  await turn(request, false);
  await request.get("http://localhost:3118/as?email=dan@example.com");
  await page.goto("http://localhost:3110/sign-in");
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(page).toHaveURL(/home/);
  await page.goto("http://localhost:3110/account");
  await expect(page.getByText("Not available yet")).toHaveCount(3);
  expect((await call(request, "x".repeat(43), "get_career_guide")).status()).toBe(404);
});
