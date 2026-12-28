import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import { enter } from "./door";
import { test } from "./quiet";

/* Listening online, with a stand-in at the other end of the line and Chrome's pretend microphone. */
const PERSON: Record<string, string> = { phone: "efe@example.com", desktop: "femi@example.com" };
async function practise(page: Page, project: string) {
  await enter(page, PERSON[project]!);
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

  await expect(page.getByText("Your voice goes to a speech service")).toBeVisible();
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

/** Everything filled in, one press before a real call. */
/** `who`: someone else than the person most tests share, who may only start twenty calls a day. */
async function openCall(page: Page, project: string, who = PERSON[project]!) {
  // The browser of a real phone cannot share a screen, though the pretend one can.
  if (project === "phone")
    await page.addInitScript(() => (MediaDevices.prototype.getDisplayMedia = undefined as never));
  await enter(page, who);
  await expect(page).toHaveURL(/\/home/);
  await nextCall(page);
}
async function nextCall(page: Page) {
  await page.goto("/live");
  await page.getByLabel("Job title").fill("Ward nurse");
}
const start = (page: Page) => page.getByRole("button", { name: "Start call" }).click();
const listening = (page: Page) =>
  expect(page.getByRole("status").filter({ hasText: /^Listening$/ })).toBeVisible({ timeout: 25_000 });
/** Ends the call and shows what was kept of it. */
async function conversation(page: Page) {
  await page.getByRole("button", { name: "End", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "End and see remarks" }).click();
  await page.getByRole("tab", { name: "Conversation" }).click({ timeout: 20_000 });
  return page.getByRole("region", { name: "What was said" });
}
/** A call on speaker, with a stand-in that tells voices apart. */
async function onSpeaker(page: Page, project: string, who?: string) {
  await openCall(page, project, who);
  // A phone has nothing to choose.
  if (project === "phone") await start(page);
  else await page.getByRole("button", { name: "My call is on speaker" }).click();
}

test("on speaker, the two voices land on their own sides, and the person can put it right", async ({ page }, info) => {
  let line: WebSocketRoute | undefined;
  let address = "";
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    address = ws.url();
    line = ws;
    tell(ws, "session_started");
    ws.onMessage(() => undefined);
  });
  let n = 0;
  const say = (...said: [string | null, string][]) => {
    const segment_index = n++;
    const words = said.flatMap(([speaker_id, text]) => text.split(" ").map((w) => ({ text: w, speaker_id })));
    line!.send(
      JSON.stringify({ message_type: "committed_transcript", segment_index, text: said.map((s) => s[1]).join(" ") }),
    );
    line!.send(JSON.stringify({ message_type: "diarized_transcript", segment_index, words }));
  };
  await onSpeaker(page, info.project.name);
  await listening(page);
  expect(new URL(address).searchParams.get("diarize")).toBe("true");
  await expect(page.getByText("Keep the call on speaker")).toBeVisible();

  say(["speaker_0", "How do you hand over a busy ward?"]);
  say(["speaker_1", "I go bed by bed."], ["speaker_0", "Good."]);
  say([null, "And after that?"]);
  // Two voices that were one person all along.
  line!.send(
    JSON.stringify({ message_type: "speakers_merged", from_speaker_id: "speaker_1", to_speaker_id: "speaker_2" }),
  );
  say(["speaker_2", "Then I ask what worries them."]);
  // During the call there are only answers. What was said is under Past calls.
  await expect(page.getByText("I go bed by bed.")).toBeHidden();
  const log = await conversation(page);
  const left = log.locator(".saidby.them");
  const right = log.locator(".saidby.me");
  await expect(left).toContainText(["How do you hand over a busy ward?", "Good."]);
  await expect(right).toContainText(["I go bed by bed.", "Then I ask what worries them."]);
  await expect(log.locator(".saidby.room")).toContainText("And after that?");
  await log.getByRole("button", { name: "Swap who said what" }).click();
  await expect(right).toContainText(["How do you hand over a busy ward?", "Good."]);
  // It stays that way.
  await page.reload();
  await page.getByRole("tab", { name: "Conversation" }).click();
  await expect(right).toContainText(["How do you hand over a busy ward?", "Good."]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

/** Every line of a call on speaker, once it is listening. */
async function calling(page: Page, project: string) {
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    sockets.push(ws);
    tell(ws, "session_started");
    ws.onMessage(() => undefined);
  });
  await onSpeaker(page, project);
  await listening(page);
  return sockets;
}

test("a call whose connection drops comes back by itself, however long it takes", async ({ page }, info) => {
  const sockets = await calling(page, info.project.name);
  let asked = 0;
  await page.route("**/api/voice/listen", (r) => (asked++, r.fulfill({ status: 503, body: "" })));
  await sockets.at(-1)!.close();
  const note = page.getByText("The connection dropped.");
  await expect(note).toBeVisible();
  // Three tries used to be the end of it.
  await expect.poll(() => asked, { timeout: 15_000 }).toBeGreaterThan(4);
  await expect(note).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: info.outputPath("dropped.png") });
  await page.unroute("**/api/voice/listen");
  await page.getByRole("button", { name: "Reconnect" }).click();
  await expect(note).toBeHidden({ timeout: 10_000 });
  await listening(page);
  tell(sockets.at(-1)!, "committed_transcript", "Thanks for joining us today.");
  await page.waitForTimeout(500);
  await expect(await conversation(page)).toContainText("Thanks for joining us today.");
});

test("when online listening has run out, the call goes on with this device and is never called a dropped connection", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "A phone cannot share a call");
  let tries = 0;
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    tries++;
    tell(ws, "session_started");
    ws.onMessage(() => undefined);
    setTimeout(() => ws.send(JSON.stringify({ message_type: "quota_exceeded", error: "no credit" })), 700);
  });
  const told = page.waitForRequest(
    (q) => q.url().endsWith("/api/voice/listen") && String(q.postDataJSON()?.after).startsWith("quota_exceeded"),
  );
  // The real one is a large download. This stand-in hears one question.
  await page.route("**/speech/index.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `export const ModelArch = {}; export class SttWorkerHost {
        loadTranscriber() { return new Promise((r) => { this.onProgress?.(0, 1, 2); setTimeout(r, 1500); }); }
        async createStream() {} setListener(_, l) { this.l = l; } async start() {} async stop() {} close() {}
        addAudio(_, a) { if (this.done || !a.some((v) => Math.abs(v) > 0.05)) return; this.done = true;
          this.l.onLineCompleted({ line: { text: "Tell me about a time something went wrong." } }); } }`,
    }),
  );
  await sharing(page, ["sound"]);
  await openCall(page, info.project.name, "spent@example.com");
  await start(page);
  await told;
  await expect(page.getByText("Getting the listener ready, 50%").first()).toBeVisible();
  await expect(page.getByText("downloads about 170 MB")).toBeVisible();
  await listening(page);
  await expect(page.getByText("downloads about 170 MB")).toBeHidden();
  await expect(page.getByText("your computer listens to the other side")).toBeVisible();
  await expect(page.getByText("The connection dropped.")).toBeHidden();
  // The two sides, once each.
  expect(tries).toBe(2);
  const log = await conversation(page);
  await expect(log).toContainText("Tell me about a time something went wrong.");
});

test("connections that end as soon as they start never use up the day's listening", async ({ page }, info) => {
  let device = false;
  await page.route("**/speech/index.js", (r) => ((device = true), r.abort()));
  let tries = 0;
  const reasons: string[] = [];
  page.on("request", (q) => {
    if (q.url().endsWith("/api/voice/listen")) reasons.push(q.postDataJSON()?.after ?? "");
  });
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    tries++;
    tell(ws, "session_started");
    ws.onMessage(() => undefined);
    setTimeout(
      () => (ws.send(JSON.stringify({ message_type: "transcriber_error", error: "no" })), void ws.close()),
      50,
    );
  });
  await onSpeaker(page, info.project.name, `short.${info.project.name}@example.com`);
  await page.waitForTimeout(12_000);
  // It was 240 of them in one call. After four the device is asked instead.
  expect(tries).toBe(4);
  expect(reasons.at(-1)).toMatch(/^transcriber_error after \d+s$/);
  expect(device).toBe(true);
});

test("a call the service will not hear any more offers one press to start again", async ({ page }, info) => {
  const sockets = await calling(page, info.project.name);
  await page.route("**/api/voice/listen", (r) => r.fulfill({ json: { pass: null } }));
  await sockets.at(-1)!.close();
  await expect(page.getByText("Listening stopped. What was heard so far is kept.")).toBeVisible({ timeout: 25_000 });
  await page.unroute("**/api/voice/listen");
  await page.getByRole("button", { name: "Reconnect" }).click();
  await listening(page);
});

test("a call on speaker carries on when voices cannot be told apart", async ({ page }, info) => {
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    if (ws.url().includes("diarize")) return void ws.close();
    tell(ws, "session_started");
    let once = false;
    ws.onMessage(() => {
      if (!once) tell(ws, "committed_transcript", "Thanks for joining us today.");
      once = true;
    });
  });
  await onSpeaker(page, info.project.name);
  await listening(page);
  await page.waitForTimeout(500);
  const log = await conversation(page);
  await expect(log.locator(".saidby.room")).toContainText("Thanks for joining us today.");
});

test("a screenshot is asked for once, then sent with one press, or taken as a photo", async ({ page }, info) => {
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    tell(ws, "session_started");
    ws.onMessage(() => undefined);
  });
  const phone = info.project.name === "phone";
  await page.addInitScript((noScreen) => {
    const asked: unknown[] = [];
    Object.assign(window, { asked });
    // A made-up screen, larger than what is sent. A phone's browser has no such thing.
    MediaDevices.prototype.getDisplayMedia = noScreen
      ? (undefined as never)
      : async (o) => {
          asked.push(o);
          const c = document.createElement("canvas");
          c.width = 2560;
          c.height = 1440;
          const g = c.getContext("2d")!;
          setInterval(() => ((g.fillStyle = "#fff"), g.fillRect(0, 0, 2560, 1440)), 50);
          return c.captureStream(10);
        };
  }, phone);
  const sent: { picture?: { type: string; data: string } }[] = [];
  page.on("request", (q) => {
    if (q.url().endsWith("/help")) sent.push(q.postDataJSON() as (typeof sent)[0]);
  });
  await onSpeaker(page, info.project.name);
  await listening(page);
  const press = page.getByRole("button", { name: "Screenshot", exact: true });
  await press.click();
  const chooser = async () => {
    const waiting = page.waitForEvent("filechooser");
    await page.getByLabel("Choose a picture").click();
    await (await waiting).setFiles("public/opening/exercise.jpg");
  };
  if (phone) {
    await expect(page.getByLabel("Take a photo")).toBeAttached();
    await chooser();
  }
  // This test has no AI, so nothing can look at it. The picture is still there to send again.
  const alert = page.getByRole("alert").filter({ hasText: "could not be read just now" });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]!.picture).toEqual(sent[0]!.picture);
  expect(sent[0]!.picture!.type).toBe("image/jpeg");
  expect(sent[0]!.picture!.data).toMatch(/^\/9j\//);
  if (phone) return;
  await expect(alert).toBeVisible();
  await press.click();
  await expect.poll(() => sent.length).toBe(3);
  expect(await page.evaluate(() => (window as unknown as { asked: unknown[] }).asked.length)).toBe(1);
  const width = await page.evaluate(async (d) => {
    const i = new Image();
    i.src = `data:image/jpeg;base64,${d}`;
    await i.decode();
    return i.width;
  }, sent[2]!.picture!.data);
  expect(width).toBe(1920);
});

/** A stand-in for the browser's question about sharing. `answers`: what is picked each time. */
const sharing = (page: Page, answers: ("sound" | "silent" | "no")[]) =>
  page.addInitScript((answers) => {
    const asked: DisplayMediaStreamOptions[] = [];
    Object.assign(window, { asked });
    MediaDevices.prototype.getDisplayMedia = (o) => {
      asked.push(o!);
      const answer = answers[asked.length - 1] ?? "no";
      if (answer === "no") return Promise.reject(new DOMException("no", "NotAllowedError"));
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      const g = c.getContext("2d")!;
      setInterval(() => ((g.fillStyle = "#fff"), g.fillRect(0, 0, 1280, 720)), 50);
      const s = c.captureStream(10);
      if (answer === "sound") {
        const sound = new AudioContext();
        const out = sound.createMediaStreamDestination();
        const tone = sound.createOscillator();
        tone.connect(out);
        tone.start();
        s.addTrack(out.stream.getAudioTracks()[0]!);
      }
      Object.assign(window, { shared: s });
      return Promise.resolve(s);
    };
  }, answers);
const timesAsked = (page: Page) => page.evaluate(() => (window as unknown as { asked: unknown[] }).asked.length);
/** Every line that is opened, by whether it tells voices apart. */
async function lines(page: Page) {
  const open: { apart: boolean }[] = [];
  await page.routeWebSocket(/speech-to-text\/realtime/, (ws) => {
    open.push({ apart: ws.url().includes("diarize") });
    tell(ws, "session_started");
    ws.onMessage(() => undefined);
  });
  return open;
}

test("one press shares the call, hears both sides, and screenshots use the same screen", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "A phone cannot share a call");
  const open = await lines(page);
  await sharing(page, ["no", "sound", "sound"]);
  await openCall(page, info.project.name);
  await start(page);
  await expect(page.getByRole("alert").filter({ hasText: "Nothing was shared" })).toBeVisible();
  // No call was made, and nothing typed is lost.
  expect(open).toEqual([]);
  await expect(page.getByLabel("Job title")).toHaveValue("Ward nurse");

  await start(page);
  await listening(page);
  await expect.poll(() => open).toEqual([{ apart: false }, { apart: false }]);
  await expect(page.getByText("Keep the call on speaker")).toBeHidden();
  const [, asked] = await page.evaluate(() => (window as unknown as { asked: object[] }).asked);
  expect(asked).toMatchObject({ audio: true, systemAudio: "include", monitorTypeSurfaces: "include" });

  const shot = page.getByRole("button", { name: "Screenshot", exact: true });
  const sent = page.waitForRequest((q) => q.url().endsWith("/help"));
  await shot.click();
  expect((await sent).postDataJSON()).toHaveProperty("picture");
  expect(await timesAsked(page)).toBe(2);

  // Once sharing has stopped, its last picture is old. The next press asks again.
  await page.evaluate(() => (window as unknown as { shared: MediaStream }).shared.getTracks().forEach((t) => t.stop()));
  await shot.click();
  await expect.poll(() => timesAsked(page)).toBe(3);
});

test("a call shared without its sound is heard through the microphone, without starting again", async ({
  page,
}, info) => {
  test.skip(info.project.name === "phone", "A phone cannot share a call");
  const open = await lines(page);
  await sharing(page, ["silent", "no", "sound"]);
  await openCall(page, info.project.name);
  await start(page);
  await listening(page);
  await expect(page.getByText("shared without its sound")).toBeVisible();
  expect(open).toEqual([{ apart: true }]);
  // Saying no the second time changes nothing: the microphone keeps listening.
  const again = page.getByRole("button", { name: "Share it again" });
  await again.click();
  await expect.poll(() => timesAsked(page)).toBe(2);
  await listening(page);
  expect(open).toHaveLength(1);
  await again.click();
  await expect(page.getByText("shared without its sound")).toBeHidden();
  await listening(page);
  await expect.poll(() => open.slice(1)).toEqual([{ apart: false }, { apart: false }]);
});

test("after a call on speaker the next one uses it too, but never a call that is only looked at again", async ({
  page,
}, info) => {
  await lines(page);
  await onSpeaker(page, info.project.name, `again.${info.project.name}@example.com`);
  await listening(page);
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  await expect(page.getByRole("button", { name: "Start listening" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole("status").filter({ hasText: "Not listening" })).toBeVisible();

  await nextCall(page);
  await start(page);
  await listening(page);
  await expect(page.getByRole("button", { name: "Share my call instead" })).toBeVisible({
    visible: info.project.name !== "phone",
  });
});
