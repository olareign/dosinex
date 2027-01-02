import { CV_MOST } from "@dosinex/recall";
import { DEFAULT_RECALL_SETTINGS as SHIPPED } from "@dosinex/recall/admin";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Brain, HelpAsk } from "../brain/brain.js";
import { ClaudeBrain } from "../brain/claude-brain.js";
import { writes } from "../testing/claude.js";
import { checkHelp } from "../brain/guard.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { type Harness, SECRETS, startApp } from "../testing/harness.js";

const CV = `Ada Obi
Senior platform engineer, Copper Lane, 2019 to 2026
Moved forty services to a new network without stopping sales.
Skills: Terraform, PostgreSQL`;
const file = (text = CV, over: object = {}) => ({
  name: "Ada platform.txt",
  data: Buffer.from(text).toString("base64"),
  ...over,
});
const call = (over: object = {}) => ({
  key: crypto.randomUUID(),
  kind: "interview",
  title: "Platform engineer",
  company: "Harbour Pay",
  allowed: true,
  ...over,
});
type Person = Awaited<ReturnType<Harness["signIn"]>>;

const asked = vi.fn<(ask: HelpAsk) => void>();
class Listening extends RulesBrain implements Brain {
  override async help(ask: HelpAsk) {
    asked(ask);
    return super.help(ask);
  }
}
let h: Harness;
let ada: Person;
let ben: Person;
beforeAll(async () => {
  h = await startApp({ brain: new Listening() });
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
});
afterAll(() => h.close());
const saved = async (who: Person, body: object = file()) => (await who.post("/v1/cvs", body)).body.cv.id as string;

describe("CVs a person uploads", () => {
  it("keeps the same CV once, and shows nobody else's", async () => {
    const id = await saved(ada);
    expect(await saved(ada, file(CV, { name: "Newer name.txt" }))).toBe(id);
    expect((await ada.get("/v1/cvs")).body).toEqual([
      { id, name: "Newer name.txt", createdAt: expect.any(String), next: true },
    ]);
    expect((await ben.get("/v1/cvs")).body).toEqual([]);
    expect((await ada.get(`/v1/cvs/${id}/text`)).body.text).toContain("Moved forty services");
    expect((await ben.get(`/v1/cvs/${id}/text`)).status).toBe(404);
    expect((await ben.del(`/v1/cvs/${id}`)).status).toBe(404);
    const refused = await ben.post("/v1/calls", call({ cvId: id }));
    expect(refused.status).toBe(400);
    expect(refused.body.fields.cvId).toContain("no longer here");
  });
  it("sorts a CV into memory only when asked", async () => {
    const before = (await ben.get("/v1/memory/imports")).body.length;
    expect((await ben.post("/v1/cvs", file())).body.learned).toBeNull();
    expect((await ben.get("/v1/memory/imports")).body).toHaveLength(before);
    expect((await ben.post("/v1/cvs", file(CV, { learn: true }))).body.learned.repeated).toBe(false);
    expect((await ben.get("/v1/memory/imports")).body).toHaveLength(before + 1);
  });
  it("refuses a file it cannot read, and more than it keeps, even two at once", async () => {
    const cyn = await h.signIn("cyn@example.com");
    expect((await cyn.post("/v1/cvs", file("short"))).status).toBe(400);
    expect((await cyn.post("/v1/cvs", { name: "x.txt", data: "" })).body.fields.file).toBe("Choose a file");
    for (let n = 1; n < CV_MOST; n++) await saved(cyn, file(`${CV}\nVersion ${n}`));
    const both = await Promise.all(["a", "b"].map((v) => cyn.post("/v1/cvs", file(`${CV}\nLast ${v}`))));
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await cyn.get("/v1/cvs")).body).toHaveLength(CV_MOST);
    // Only the one they agreed to makes room, and only when room is needed.
    const old = (await cyn.get("/v1/cvs")).body.at(-1);
    const swapped = await cyn.post("/v1/cvs", file(`${CV}\nNewest`, { replaces: old.id }));
    expect(swapped.status).toBe(201);
    const now = (await cyn.get("/v1/cvs")).body.map((c: { id: string }) => c.id);
    expect(now).toHaveLength(CV_MOST);
    expect(now).toContain(swapped.body.cv.id);
    expect(now).not.toContain(old.id);
    // Someone else's cannot be taken away to make room, and an unreadable file takes nothing away.
    const theirs = await saved(ben);
    await cyn.post("/v1/cvs", file(`${CV}\nOne more`, { replaces: theirs }));
    expect((await ben.get("/v1/cvs")).body.map((c: { id: string }) => c.id)).toContain(theirs);
    await cyn.post("/v1/cvs", file("short", { replaces: now[0] }));
    expect((await cyn.get("/v1/cvs")).body.map((c: { id: string }) => c.id)).toContain(now[0]);
    // One already there is still fine.
    expect((await cyn.post("/v1/cvs", file(`${CV}\nNewest`))).status).toBe(201);
  });
  it("goes with everything else when memory is deleted", async () => {
    const dan = await h.signIn("dan@example.com");
    await saved(dan);
    await dan.del("/v1/memory");
    expect((await dan.get("/v1/cvs")).body).toEqual([]);
  });
});

describe("the card's summary of a CV", () => {
  it("is worked out from the CV alone, kept, and only for its owner", async () => {
    const eve = await h.signIn("eve@example.com");
    const id = await saved(eve);
    const first = await eve.get(`/v1/cvs/${id}/brief`);
    expect(first.status).toBe(200);
    expect(first.body.roles.join(" ")).toMatch(/platform engineer/i);
    expect(first.body.summary).toMatch(/Copper Lane/);
    expect(first.body.fields).not.toContain("General");
    expect(first.body.fields[0]).toBe("Cloud and DevOps");
    // The second time it comes from the CV's row, the same as before.
    expect((await eve.get(`/v1/cvs/${id}/brief`)).body).toEqual(first.body);
    expect((await ben.get(`/v1/cvs/${id}/brief`)).status).toBe(404);
  });
  it("names the person, says where a field came from, and counts a call made since", async () => {
    const fay = await h.signIn("fay@example.com");
    const id = await saved(fay);
    const first = (await fay.get(`/v1/cvs/${id}/brief`)).body;
    expect(first.name).toBe("Ada Obi");
    expect(first.why["Cloud and DevOps"]).toMatch(/platform engineer/i);
    expect(first.fields).not.toContain("Mobile");
    await fay.post("/v1/calls", call({ title: "Mobile developer" }));
    const then = (await fay.get(`/v1/cvs/${id}/brief`)).body;
    expect(then.fields).toContain("Mobile");
    expect(then.why.Mobile).toBe("Your role on a past call");
    expect(then.roles).toContain("Mobile developer");
  });
  it("joins the job's topics to the CV's, for its owner only", async () => {
    const gil = await h.signIn("gil@example.com");
    const id = await saved(gil);
    const topics = async (job: string) => gil.post(`/v1/cvs/${id}/topics`, { job });
    const alone = (await topics("")).body.topics;
    expect(alone).toEqual((await gil.get(`/v1/cvs/${id}/brief`)).body.topics);
    const both = (await topics("Skills: PostgreSQL, Kubernetes")).body.topics;
    expect(both.indexOf("PostgreSQL")).toBeLessThan(both.indexOf("Kubernetes"));
    expect(both).toEqual(expect.arrayContaining(alone));
    expect((await topics("x".repeat(8001))).status).toBe(400);
    expect((await gil.post(`/v1/cvs/${id}/topics`, {})).status).toBe(400);
    expect((await ben.post(`/v1/cvs/${id}/topics`, { job: "Kubernetes" })).status).toBe(404);
  });
});

describe("the details kept for the next call", () => {
  const details = (cvId: string | null, over: object = {}) => ({
    name: "Ada Obi",
    cvId,
    summary: "Moved services.",
    field: "Cloud and DevOps",
    role: "Platform engineer",
    job: "Keep it running.",
    topics: ["Terraform"],
    more: "",
    ...over,
  });
  it("starts from the last call's role, then keeps what they saved, never the company", async () => {
    const ian = await h.signIn("ian@example.com");
    expect((await ian.get("/v1/cvs/details")).body).toMatchObject({ role: "", cvId: null });
    await ian.post("/v1/calls", call({ title: "Site reliability engineer" }));
    expect((await ian.get("/v1/cvs/details")).body.role).toBe("Site reliability engineer");
    const id = await saved(ian);
    expect((await ian.put("/v1/cvs/details", { ...details(id), company: "Harbour Pay" })).status).toBe(204);
    expect((await ian.get("/v1/cvs/details")).body).toEqual(details(id));
    expect((await ian.put("/v1/cvs/details", details(id, { role: "Cloud engineer" }))).status).toBe(204);
    expect((await ian.get("/v1/cvs/details")).body.role).toBe("Cloud engineer");
    // A deleted CV takes its summary and topics with it. The role is the person's own.
    await ian.del(`/v1/cvs/${id}`);
    expect((await ian.get("/v1/cvs/details")).body).toEqual(
      details(null, { role: "Cloud engineer", summary: "", topics: [] }),
    );
  });
  it("is seen by nobody else, refuses another person's CV, and goes with memory", async () => {
    const jan = await h.signIn("jan@example.com");
    const mine = await saved(jan);
    await jan.put("/v1/cvs/details", details(mine));
    expect((await ben.get("/v1/cvs/details")).body.summary).toBe("");
    expect((await ben.put("/v1/cvs/details", details(mine))).status).toBe(400);
    expect((await jan.put("/v1/cvs/details", details(mine, { job: "x".repeat(8001) }))).status).toBe(400);
    await jan.del("/v1/memory");
    expect((await jan.get("/v1/cvs/details")).body).toMatchObject({ cvId: null, summary: "", job: "", topics: [] });
  });
  it("needs someone signed in", async () => {
    for (const method of ["GET", "PUT"])
      expect(
        (await fetch(`${h.base}/v1/cvs/details`, { method, headers: { "x-recall-web": SECRETS.web } })).status,
      ).toBe(401);
  });
});

describe("a call with a CV", () => {
  const question = "How did you move forty services to a new network?";
  const help = async (id: string) => {
    const res = await fetch(`${h.base}/v1/calls/${id}/help`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-recall-web": SECRETS.web,
        Authorization: `Bearer ${ada.token}`,
      },
      body: JSON.stringify({ key: crypto.randomUUID(), asked: true, lines: [{ who: "them", text: question }] }),
    });
    return JSON.parse((await res.text()).trim().split("\n").at(-1)!).done;
  };
  it("answers from the chosen CV and says so, and from no other", async () => {
    const id = await saved(ada);
    const other = await saved(
      ada,
      file("Ada Obi, pastry chef at the Corner Bakery since 2019. Bakes bread every day."),
    );
    const made = (await ada.post("/v1/calls", call({ cvId: id }))).body;
    expect(made.cv).toMatchObject({ id });
    expect(made.hints).toContain("Copper Lane".split(" ")[0]);
    const got = await help(made.id);
    expect(got).toMatchObject({ basis: "cv", item: null });
    expect(got.say).toContain("forty services");
    expect(asked.mock.lastCall![0].cv).toContain("Copper Lane");
    expect(asked.mock.lastCall![0].cv).not.toContain("Bakery");
    // A list of calls never carries the words of a CV.
    expect(JSON.stringify((await ada.get("/v1/calls")).body)).not.toContain("forty services to a new network without");
    // Deleting it leaves the call, which then goes on from memory alone.
    await ada.del(`/v1/cvs/${id}`);
    expect((await ada.get(`/v1/calls/${made.id}`)).body.cv).toBeNull();
    expect((await help(made.id)).basis).toBe("none");
    await ada.del(`/v1/cvs/${other}`);
  });
  it("offers the CV of the last call for the next one, until a newer one is uploaded", async () => {
    const next = async () => (await ada.get("/v1/cvs")).body.find((c: { next: boolean }) => c.next)?.id;
    const first = await saved(ada, file(`${CV} first`));
    const second = await saved(ada, file(`${CV} second`));
    expect(await next()).toBe(second);
    await ada.post("/v1/calls", call({ cvId: first }));
    expect(await next()).toBe(first);
    const third = await saved(ada, file(`${CV} third`));
    expect(await next()).toBe(third);
    for (const id of [first, second, third]) await ada.del(`/v1/cvs/${id}`);
    expect(await next()).toBeUndefined();
  });
  it("keeps the CV of a call that is still ahead", async () => {
    const id = await saved(ada);
    const at = new Date(Date.now() + 86_400_000).toISOString();
    const plan = await ada.post("/v1/calls/planned", { ...call({ cvId: id }), at });
    expect(plan.body.cv).toMatchObject({ id });
  });
  it("works without one, as before", async () => {
    expect((await ada.post("/v1/calls", call())).body.cv).toBeNull();
  });
});

describe("the admin's switch", () => {
  it("stops new CVs for calls, and lets people delete theirs", async () => {
    const eve = await h.signIn("eve@example.com");
    const id = await saved(eve);
    const admin = h.admin();
    const now = (await admin.get("/v1/admin/settings")).body;
    const save = (callCvs: boolean, version: number) =>
      admin.put("/v1/admin/settings", {
        settings: { ...SHIPPED, features: { ...SHIPPED.features, callCvs } },
        version,
      });
    const off = await save(false, now.version);
    expect((await eve.get("/v1/me")).body.features.callCvs).toBe(false);
    expect((await eve.post("/v1/cvs", file(`${CV} two`))).status).toBe(403);
    expect((await eve.del(`/v1/cvs/${id}`)).status).toBe(204);
    await save(true, off.body.version);
  });
});

describe("what the AI may say from a CV", () => {
  const ask: HelpAsk = {
    kind: "interview",
    title: "Platform engineer",
    company: "Harbour Pay",
    about: "",
    cv: CV,
    items: [],
    lines: [{ who: "them", text: "What did you do at Copper Lane?" }],
    asked: true,
  };
  const said = (say: string) => ({ question: "What did you do there?", itemId: "cv", say });
  it("holds it to what the CV says", () => {
    const r = checkHelp(said("I moved **forty services** at Copper Lane. I saved 90%. I ran it all at Contoso."), ask);
    expect(r).toMatchObject({ basis: "cv", item: null, say: "I moved **forty services** at Copper Lane." });
  });
  it("may say what is known about a tool, and never that they used one the CV does not name", () => {
    const known = "I moved forty services. A canary release sends a little traffic to Kubernetes first.";
    expect(checkHelp(said(known), ask).say).toBe(known);
    expect(checkHelp(said("I moved forty services. I built it all on Kubernetes."), ask).say).toBe(
      "I moved forty services.",
    );
  });
  it("never calls a plan their CV, also when the AI says it is", () => {
    const plan = "- I'd **move one service** first.\nI would start with the smallest one and watch it for a day.";
    expect(checkHelp(said(plan), ask)).toMatchObject({ basis: "none", say: plan });
    const both = "- I **moved forty services**.\nI moved forty services at Copper Lane.\nHere, I would start smaller.";
    expect(checkHelp(said(both), ask)).toMatchObject({ basis: "cv", say: both });
  });
  it("keeps the figures that explain a tool, and drops the ones about the person", () => {
    const why = "I moved forty services. A readiness check runs every 10 seconds by default.";
    expect(checkHelp(said(why), ask).say).toBe(why);
    expect(checkHelp(said("I moved forty services. That cut costs by 90%."), ask).say).toBe("I moved forty services.");
  });
  it("never points at code or leaves a blank, because the answer is spoken", () => {
    for (const bad of [
      "The code below shows the create call.",
      "This handler shows how a repeat changes nothing.",
      "This shows the lock in front of the check.",
      "Here's a short snippet of it.",
      "I'd give [number] hours a week.",
    ])
      expect(checkHelp(said(`I moved forty services. ${bad}`), ask).say, bad).toBe("I moved forty services.");
    const fine = "I moved forty services. The test shows up in every review.";
    expect(checkHelp(said("I moved forty services. The page shows success."), ask).say).toContain("The page shows");
    expect(checkHelp(said(fine), ask).say).toContain("moved");
  });
  it("never lets a blank to fill in through, whatever it looks like", () => {
    for (const bad of [
      "I've used [input the tool or tools you have used in this role].",
      "I'd use <your tool> for that.",
      "I'd use {tool name} for that.",
      "I'd use (insert your tools) for that.",
      "I'd use ____ for that.",
      "Input your tools here.",
    ])
      for (const itemId of ["cv", "none"])
        expect(checkHelp({ ...said(`I'd watch it closely. ${bad}`), itemId }, ask).say, bad).toBe(
          "I'd watch it closely.",
        );
    const code = "I'd put the button in a <button>, not a <div>.";
    expect(checkHelp({ ...said(code), itemId: "none" }, ask).say).toBe(code);
  });
  it("keeps words about code that only look like a blank", () => {
    for (const fine of [
      "I'd link the label to its <input> with an id.",
      "I'd wrap the row in an <a> so it opens in a new tab.",
      "I'd type it as Array<number> and return a Promise<string[]>.",
      "I'd read items[0] first.",
      "I'd take { name, age } out of the props.",
      "I'd check the input your users send before saving it.",
      "I'd fix the slow query (add an index first).",
    ])
      expect(checkHelp({ ...said(fine), itemId: "none" }, ask).say, fine).toBe(fine);
    for (const bad of [
      "I'd use **[tool]** for that.",
      "I'd use [your tool for that.",
      "I'd use <company> for that.",
      "I'd use insert your tool here for that.",
      "I'd use (your tool) for that.",
    ])
      expect(checkHelp({ ...said(`I'd watch it closely. ${bad}`), itemId: "none" }, ask).say, bad).toBe(
        "I'd watch it closely.",
      );
  });
  it("names the usual tools of the job beside their own, and tags that answer as not on the CV", () => {
    const mixed =
      "- I've used **Terraform** and PostgreSQL.\n- For this role I'd also use **Argo CD** for Kubernetes releases.";
    expect(checkHelp(said(mixed), ask)).toMatchObject({ basis: "none", say: mixed });
    const pick = "I've used Terraform. My pick for Kubernetes releases is Argo CD.";
    expect(checkHelp(said(pick), ask)).toMatchObject({ basis: "none", say: pick });
    const theirs = "I've used Terraform and PostgreSQL.";
    expect(checkHelp(said(theirs), ask)).toMatchObject({ basis: "cv", say: theirs });
    const usual = "I'd use Prometheus for the numbers and Grafana to show them.";
    expect(checkHelp({ ...said(usual), itemId: "none" }, ask)).toMatchObject({ basis: "none", say: usual });
    // One they never named is still never something they used.
    expect(checkHelp(said("I've used Terraform. I've used Argo CD."), ask).say).toBe("I've used Terraform.");
  });
  it("never says they used a tool that only the advert or the other side named", () => {
    const about = { ...ask, about: "We run Redis and Kafka." };
    const got = checkHelp(said("I moved forty services. I cached the searches in Redis."), about);
    expect(got.say).toBe("I moved forty services.");
  });
  it("never guesses a start date, hours or pay, and uses what the person told", () => {
    const h = {
      ...said("I'd give you full time. I'd plan on 40 hours a week."),
      question: "How many hours a week could you give?",
    };
    expect(checkHelp({ ...h, itemId: "none" }, ask).say).toMatch(/^I'd like to agree that with you/);
    const lines = [{ who: "me" as const, text: "I can do 20 to 30 hours a week." }, ...ask.lines];
    const own = { ...h, itemId: "none", say: "I'd give you 20 to 30 hours a week." };
    expect(checkHelp(own, { ...ask, lines }).say).toBe(own.say);
  });
  it("lets the person's own words on the call add to the CV", () => {
    const lines = [{ who: "me" as const, text: "I connected Stripe at Copper Lane." }, ...ask.lines];
    const say = "I connected Stripe at Copper Lane.";
    expect(checkHelp(said(say), { ...ask, lines }).say).toBe(say);
    const onlySaid = checkHelp({ ...said(say), itemId: "said" }, { ...ask, lines });
    expect(onlySaid).toMatchObject({ basis: "none", say });
    // The other side naming it is not the person saying it.
    const them = [{ who: "them" as const, text: "Did you connect Stripe at Copper Lane?" }, ...ask.lines];
    expect(checkHelp({ ...said(say), itemId: "said" }, { ...ask, lines: them }).say).toBe("");
  });
  it("takes out the marks around a command, because the answer is read out", () => {
    const got = checkHelp(said("I moved forty services. `kubectl drain` empties a server first."), ask);
    expect(got.say).toBe("I moved forty services. kubectl drain empties a server first.");
  });
  it("is not called from the CV when nothing true is left, or when there is no CV", () => {
    expect(checkHelp(said("I saved 90% at Contoso."), ask).basis).toBe("none");
    expect(checkHelp(said("I would check the plan first."), { ...ask, cv: "" }).basis).toBe("none");
  });
  it("sends the CV only when there is one", async () => {
    const { client, stream } = writes("Q: What did you do there?\nFROM: cv\nI moved forty services.");
    const brain = new ClaudeBrain("a-model", client);
    expect((await brain.help(ask))?.basis).toBe("cv");
    expect(JSON.stringify(stream.mock.lastCall)).toContain("Copper Lane");
    await brain.help({ ...ask, cv: "" }).catch(() => undefined);
    expect(JSON.stringify(stream.mock.lastCall)).not.toContain("<cv>");
  });
});
