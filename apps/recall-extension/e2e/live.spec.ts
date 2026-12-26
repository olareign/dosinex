import type { BrowserContext, Page, WebSocketRoute } from "@playwright/test";
import { expect, person, signIn, test, turnExtension, WEB } from "./browser";

/*
 * A live call with the extension: the real tab sound reaches Recall's page without the browser asking what to share,
 * and the answer shows on the card on top of the call. The listening service is a stand-in.
 */
const SITE = "http://127.0.0.1:3110/pricing";
const QUESTION = "Tell me about a time you fixed payouts.";
const STORY = {
  title: "Moved payouts to a queue",
  body: "Payouts failed every day at Harbour Pay. I moved them to a queue with retries. Failures stopped within a week.",
};

type Ears = { sockets: WebSocketRoute[]; heard: number[] };
async function ears(context: BrowserContext): Promise<Ears> {
  const got: Ears = { sockets: [], heard: [] };
  await context.routeWebSocket(/speech-to-text/, (ws) => {
    const i = got.sockets.push(ws) - 1;
    got.heard[i] = 0;
    ws.onMessage(() => void got.heard[i]!++);
    ws.send(JSON.stringify({ message_type: "session_started" }));
  });
  return got;
}
const says = (ws: WebSocketRoute, text: string) =>
  ws.send(JSON.stringify({ message_type: "committed_transcript", text, segment_index: 0 }));

async function openCall(context: BrowserContext): Promise<Page> {
  await context.grantPermissions(["microphone"], { origin: WEB });
  const recall = await context.newPage();
  await recall.goto(`${WEB}/sign-in`);
  await signIn(recall);
  await recall.waitForURL(/home/);
  await recall.goto(`${WEB}/live`);
  await recall.getByLabel("Job title").fill("Engineer");
  await recall.getByRole("checkbox").check();
  await recall.getByRole("button", { name: "Go to the call screen" }).click();
  return recall;
}

test.beforeEach(async ({ ext }) => {
  await turnExtension(true);
  await person("hana@example.com", [STORY]);
  void ext;
});

test("hears the call's tab with nothing to share, and answers on the card there", async ({ ext }) => {
  const got = await ears(ext.context);
  const call = await ext.context.newPage();
  await call.goto(SITE);
  const panel = await ext.openOn(call);
  await panel.sees("Recall can hear the call on 127.0.0.1");
  const recall = await openCall(ext.context);
  await expect(recall.getByText("Recall hears your call on 127.0.0.1")).toBeVisible();
  // Would fail the test by hanging on the browser's own question.
  await recall.evaluate(() => {
    MediaDevices.prototype.getDisplayMedia = () => Promise.reject(new Error("asked what to share"));
  });
  await recall.getByRole("button", { name: "Start listening" }).click();
  await expect(recall.getByText(/Listening, 0:/)).toBeVisible();
  await expect.poll(() => got.heard.filter((n) => n > 5).length, { message: "both sides are heard" }).toBe(2);

  const card = call.locator("#dosinex-recall-card");
  await expect(card.getByText("Listening for a question")).toBeVisible();
  // A web page cannot keep it out of a shared screen, so it says so and offers no switch.
  await expect(card.getByText("Others see this card if you share this tab or your whole screen.")).toBeVisible();
  await expect(card.getByRole("switch")).toBeHidden();
  await expect.poll(() => call.evaluate(() => document.visibilityState)).toBe("visible");
  await panel.sees("Recall is listening");

  says(got.sockets[0]!, QUESTION);
  await expect(card.locator("li").first()).toBeVisible({ timeout: 20_000 });
  await expect(card.locator(".m")).toHaveText(/memory/);
  await call.screenshot({ path: "test-results/shots/card.png" });

  // To another corner, by dragging and by keyboard, and see-through.
  const box = (await card.locator(".c").boundingBox())!;
  const grip = (await card.locator(".grip").boundingBox())!;
  await call.mouse.move(grip.x + 30, grip.y + 10);
  await call.mouse.down();
  await call.mouse.move(40, 30, { steps: 5 });
  await call.mouse.up();
  const moved = (await card.locator(".c").boundingBox())!;
  expect(moved.x).toBeLessThan(box.x);
  expect(moved.y).toBeLessThanOrEqual(box.y);
  await card.locator(".grip").press("ArrowRight");
  await expect.poll(async () => (await card.locator(".c").boundingBox())!.x).toBeGreaterThan(moved.x);
  await card.locator("input").fill("0");
  await expect(card.locator(".c")).toHaveCSS("background-color", /rgba\(20, 16, 50, 0\)/);
  await call.screenshot({ path: "test-results/shots/card-clear.png" });

  // Words, controls and buttons keep one margin.
  const lefts = await card.evaluate((h) =>
    [".dot", ".b p", "label", ".t .p"].map((q) => {
      const n = h.shadowRoot!.querySelector(q)!;
      return Math.round(n.getBoundingClientRect().left + (q === "label" ? 16 : 0));
    }),
  );
  expect(new Set(lefts).size, String(lefts)).toBe(1);

  await card.getByRole("button", { name: "Screenshot" }).click();
  await expect(recall.getByText("Sent to Recall").or(recall.locator(".chat img")).first()).toBeAttached({
    timeout: 20_000,
  });
  await expect(card.locator(".c")).toBeVisible();

  await card.getByRole("button", { name: "Pause" }).click();
  await expect(card.getByText(/Paused/)).toBeVisible();
  await card.getByRole("button", { name: "Carry on" }).click();
  await expect(card.getByText(/Listening,/)).toBeVisible();

  // The page loads again: the card comes back.
  await call.reload();
  await expect(card.locator(".c")).toBeVisible();

  await card.getByRole("button", { name: "End" }).click();
  await expect(recall.getByText("End this call?")).toBeVisible();
  await recall.getByRole("button", { name: "End and see remarks" }).click();
  await expect(card).toHaveCount(0);
  await panel.sees("Live call", "Start a live call");
});

test("the card floats outside the page and comes back", async ({ ext }) => {
  await ears(ext.context);
  const call = await ext.context.newPage();
  await call.goto(SITE);
  await ext.openOn(call);
  const recall = await openCall(ext.context);
  await recall.getByRole("button", { name: "Start listening" }).click();
  const card = call.locator("#dosinex-recall-card");
  await expect(card.locator(".c")).toBeVisible();
  const opens = ext.context.waitForEvent("page");
  await card.getByRole("button", { name: "Float outside" }).click();
  const out = await opens;
  await expect(out.locator(".c.out")).toBeVisible();
  await expect(out.getByText(/Listening, 0:/)).toBeVisible();
  await expect(out.locator(".c")).toHaveCSS("border-radius", "0px");
  await out.screenshot({ path: "test-results/shots/card-out.png" });
  await expect(card.locator(".c")).toHaveCount(0);
  await out.close();
  await expect(card.locator(".c")).toBeVisible();
});

test("a call opened without the extension's tab, or with it switched off, is shared as before", async ({ ext }) => {
  await ears(ext.context);
  const recall = await openCall(ext.context);
  await expect(recall.getByText("When your browser asks")).toBeVisible();
  const call = await ext.context.newPage();
  await call.goto(SITE);
  await ext.openOn(call);
  await expect(recall.getByText("Recall hears your call on 127.0.0.1")).toBeVisible();
  await turnExtension(false);
  await recall.reload();
  await expect(recall.getByText("When your browser asks")).toBeVisible();
  await turnExtension(true);
});
