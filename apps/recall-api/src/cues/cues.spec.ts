import { afterAll, beforeAll, expect, it } from "vitest";
import type { Cue, Item, Page } from "@dosinex/recall";
import { HISTORY, startApp, type Caller, type Harness } from "../testing/harness.js";

let h: Harness;
let ada: Caller;
let ben: Caller;
let story: Item;
beforeAll(async () => {
  h = await startApp();
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
  await ada.post("/v1/memory/imports/paste", { text: HISTORY });
  await h.drain();
  story = (await ada.get<Page<Item>>("/v1/memory/items?kind=story")).body.items[0]!;
});
afterAll(() => h.close());

it("makes cues from a kept story only, using the person's own words (RCL-4)", async () => {
  expect((await ada.post("/v1/cues", { itemId: story.id })).status).toBe(404);
  await ada.post(`/v1/memory/items/${story.id}/state`, { state: "kept" });
  const r = await ada.post<Cue>("/v1/cues", { itemId: story.id });
  expect(r).toMatchObject({ status: 201, body: { basis: "memory", title: story.title, story: story.body } });
  const words = new Set(story.body.toLowerCase().match(/[a-z0-9]+/g));
  for (const c of r.body.cards)
    for (const text of [c.words, ...c.details])
      for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) expect(words).toContain(w);
  // Asking again returns the same cue rather than a second one.
  expect((await ada.post<Cue>("/v1/cues", { itemId: story.id })).body.id).toBe(r.body.id);
});

it("finds a story by a word in it, and edits its cues", async () => {
  const [cue] = (await ada.get<Cue[]>("/v1/cues?search=queue")).body;
  expect(cue).toBeTruthy();
  expect((await ada.get("/v1/cues?search=zebra")).body).toEqual([]);
  const cards = [{ label: "Say first", words: "Stopped the queue", details: ["Nothing else went out"] }];
  expect((await ada.patch(`/v1/cues/${cue!.id}`, { title: "Payouts", cards })).body).toMatchObject({
    title: "Payouts",
    cards,
  });
  expect((await ada.patch(`/v1/cues/${cue!.id}`, { title: "Payouts", cards: [] })).status).toBe(400);
  expect((await ben.patch(`/v1/cues/${cue!.id}`, { title: "x", cards })).status).toBe(404);
  expect((await ben.del(`/v1/cues/${cue!.id}`)).status).toBe(404);
  expect((await ben.get("/v1/cues")).body).toEqual([]);
});

it("takes the cues away when the item is removed", async () => {
  await ada.post(`/v1/memory/items/${story.id}/state`, { state: "removed" });
  expect((await ada.get("/v1/cues")).body).toEqual([]);
});
