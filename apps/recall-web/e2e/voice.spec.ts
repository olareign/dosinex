import { expect, type Page, test, type WebSocketRoute } from "@playwright/test";

/* Listening online, with a stand-in at the other end of the line and Chrome's pretend microphone. */
const PERSON: Record<string, string> = { phone: "efe@example.com", desktop: "femi@example.com" };
async function practise(page: Page, project: string) {
  // Its own visitor for each browser, so tests running beside this one cannot swap the person.
  await page.context().addCookies([{ name: "visitor", value: PERSON[project]!, url: "http://localhost:3118" }]);
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(page).toHaveURL(/\/home/);
  await page.goto("/practice");
  await page.getByLabel("Job title").fill("Ward nurse");
  await page.getByLabel("Company (optional)").fill("Lagoon Hospital");
  await page.getByRole("radio", { name: "3", exact: true }).click();
  await page.getByRole("button", { name: "Start the practice" }).click();
  await expect(page.getByText("Question 1 of 3")).toBeVisible();
}
/**
 * Starts answering. How fast the computer hands over its microphone is not ours to test, and a busy one can take many
 * seconds, so that wait is separate. What comes after it keeps the usual limits.
 */
async function answer(page: Page) {
  await page.getByRole("button", { name: "Start answering" }).click();
  await expect(page.getByText("Opening the microphone")).toBeHidden({ timeout: 25_000 });
}
type Told = { audio_base_64: string; commit: boolean };
const tell = (ws: WebSocketRoute, message_type: string, text = "") => ws.send(JSON.stringify({ message_type, text }));

test("words come back while speaking, the last ones too, and the question is read out", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let pieces = 0;
  let address = "";
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    address = ws.url();
    // Slow to answer: what is said meanwhile must be kept.
    setTimeout(() => tell(ws, "session_started"), 700);
    ws.onMessage((m) => {
      const t = JSON.parse(String(m)) as Told;
      if (t.commit) return tell(ws, "committed_transcript", "and I rang every ward myself.");
      pieces++;
      if (pieces === 2) tell(ws, "committed_transcript", "The night rota broke at Lagoon Hospital");
      if (pieces === 9) tell(ws, "partial_transcript", "and I rang");
    });
  });
  const read = page.waitForResponse((r) => r.url().includes("/api/voice/question/"));
  await practise(page, info.project.name);
  expect((await read).status()).toBe(200);

  await expect(page.getByText("Your voice goes to ElevenLabs")).toBeVisible();
  await answer(page);
  await expect(page.getByText(/Listening, 0:/)).toBeVisible();
  await expect(page.locator(".said.me")).toHaveText("The night rota broke at Lagoon Hospital and I rang");
  // Six or more pieces were said before the line was open.
  expect(pieces).toBeGreaterThan(6);
  const at = new URL(address);
  expect(at.searchParams.get("token")).toBe("sutkn_test");
  expect(at.searchParams.getAll("keyterms")).toContain("Lagoon Hospital");

  await page.getByRole("button", { name: "Stop and see my words" }).click();
  await expect(page.getByLabel("What Recall heard")).toHaveValue(
    "The night rota broke at Lagoon Hospital and I rang every ward myself.",
  );
  await page.getByRole("button", { name: "Get feedback" }).click();
  await expect(page.getByText(/You covered \d of 4/)).toBeVisible();
  // Feedback is what the person sees next, also on a phone.
  await expect(page.getByText(/You covered \d of 4/)).toBeInViewport();
  expect(errors).toEqual([]);
});

test("a dropped line is picked up again and nothing heard is lost", async ({ page }, info) => {
  let lines = 0;
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    const n = ++lines;
    let heard = false;
    tell(ws, "session_started");
    ws.onMessage((m) => {
      const t = JSON.parse(String(m)) as Told;
      if (t.commit) return tell(ws, "committed_transcript", "");
      if (heard) return;
      heard = true;
      tell(ws, "partial_transcript", n === 1 ? "Before the drop." : "After the drop.");
      if (n === 1) setTimeout(() => void ws.close(), 200);
    });
  });
  await practise(page, info.project.name);
  await answer(page);
  await expect(page.locator(".said.me")).toHaveText("Before the drop. After the drop.");
  await expect(page.getByText(/Listening, 0:/)).toBeVisible();
  // Moving on lets go of the line.
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText(/Paused, 0:/)).toBeVisible();
  await page.getByRole("button", { name: "Carry on" }).click();
  await page.getByRole("button", { name: "Stop and see my words" }).click();
  await expect(page.getByLabel("What Recall heard")).toHaveValue("Before the drop. After the drop.");
});

test("when the computer’s sound breaks, listening starts again by itself", async ({ page }, info) => {
  let pieces = 0;
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    tell(ws, "session_started");
    ws.onMessage((m) => {
      if (!(JSON.parse(String(m)) as Told).commit) pieces++;
    });
  });
  await page.addInitScript(() => {
    const Real = AudioContext;
    const made: AudioContext[] = [];
    Object.assign(window, { made });
    window.AudioContext = class extends Real {
      constructor(o?: AudioContextOptions) {
        super(o);
        made.push(this);
      }
    };
  });
  await practise(page, info.project.name);
  await answer(page);
  await expect.poll(() => pieces).toBeGreaterThan(3);
  await page.evaluate(() => (window as unknown as { made: AudioContext[] }).made.at(-1)!.suspend());
  await page.waitForTimeout(600);
  const before = pieces;
  await expect.poll(() => pieces, { timeout: 10_000 }).toBeGreaterThan(before + 5);
  await expect(page.getByText(/Listening, 0:/)).toBeVisible();
});

test("when the service is away the device takes over, and reading out stays off once turned off", async ({
  page,
}, info) => {
  await page.route("**/api/voice/listen", (r) => r.fulfill({ json: { pass: null } }));
  // The device's own listener is a big download: seeing it asked for is enough here.
  const asked = page.waitForRequest("**/speech/index.js");
  await page.route("**/speech/index.js", (r) => r.abort());
  await practise(page, info.project.name);
  await page.getByRole("button", { name: "Start answering" }).click();
  await asked;
  await expect(page.getByText("Your voice is turned into words on this device")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "type your answer instead" })).toBeVisible();

  const off = page.getByRole("button", { name: "Read each question out by itself" });
  await expect(off).toHaveAttribute("aria-pressed", "true");
  await off.click();
  await page.reload();
  await expect(off).toHaveAttribute("aria-pressed", "false");
});

test("a slow service never leaves someone waiting on Starting", async ({ page }, info) => {
  // The address comes late and the line never says it is ready: two waits, one limit.
  await page.route("**/api/voice/listen", async (r) => {
    await new Promise((done) => setTimeout(done, 5000));
    await r.continue();
  });
  await page.routeWebSocket(/speech-to-text\/realtime/, () => undefined);
  await page.route("**/speech/index.js", (r) => r.abort());
  await practise(page, info.project.name);
  // Watched from the start: with a slow microphone the device can take over before "Opening" goes away.
  const asked = page.waitForRequest("**/speech/index.js", { timeout: 35_000 });
  await answer(page);
  await asked;
  await expect(page.getByRole("alert").filter({ hasText: "type your answer instead" })).toBeVisible();
});

test("nobody is told to talk before the microphone is open", async ({ page }, info) => {
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      await new Promise<void>((open) => addEventListener("open-it", () => open(), { once: true }));
      return real(c);
    };
  });
  // Never ready, so the words for an open microphone stay on the screen.
  await page.routeWebSocket(/speech-to-text\/realtime/, () => undefined);
  await practise(page, info.project.name);
  await page.getByRole("button", { name: "Start answering" }).click();
  await expect(page.getByText("Opening the microphone")).toBeVisible();
  await expect(page.getByText("Start talking")).toBeHidden();
  await page.evaluate(() => dispatchEvent(new Event("open-it")));
  await expect(page.getByText("Start talking. Your first words are kept.")).toBeVisible({ timeout: 25_000 });
});
