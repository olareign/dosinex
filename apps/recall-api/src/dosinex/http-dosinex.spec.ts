import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { verifyToken } from "@dosinex/recall/tokens";
import { HttpDosinex } from "./dosinex.port.js";

/** The real client against a real server: what it sends, and what it does with bad answers. */
const secret = "s".repeat(40);
let server: Server;
let dosinex: HttpDosinex;
let asked: IncomingMessage[] = [];
let answer: { status: number; body?: unknown; location?: string };
const facts = {
  id: "main",
  label: "Main CV",
  jobTitle: "",
  jobCompany: "",
  headline: "",
  summary: "",
  skills: ["Go"],
  roles: [],
  projects: [],
  certifications: [],
  education: [],
};

beforeAll(async () => {
  server = createServer((req, res) => {
    asked.push(req);
    res
      .writeHead(answer.status, {
        "Content-Type": "application/json",
        ...(answer.location && { Location: answer.location }),
      })
      .end(JSON.stringify(answer.body ?? {}));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  dosinex = new HttpDosinex(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, secret);
});
afterAll(() => new Promise((done) => server.close(done)));
beforeEach(() => {
  asked = [];
  answer = { status: 200, body: facts };
});

it("asks as the signed-in person, with a short-lived token meant for Dosinex only", async () => {
  expect(await dosinex.cv("Ada@Example.com", "main")).toMatchObject({ label: "Main CV" });
  const token = asked[0]!.headers.authorization!.replace("Bearer ", "");
  const claims = verifyToken(token, { aud: "dosinex-recall", secret });
  expect(claims).toMatchObject({ sub: "ada@example.com" });
  expect(claims!.exp - claims!.iat).toBeLessThanOrEqual(60);
  expect(verifyToken(token, { aud: "recall-handoff", secret })).toBeNull();
});

it("cannot be steered to another address by what a person typed", async () => {
  await dosinex.page("ada@example.com", "../../v1/admin?x=1#");
  expect(asked[0]!.url).toBe("/v1/recall/pages/..%2F..%2Fv1%2Fadmin%3Fx%3D1%23");
});

it("says nothing is there on 404, and fails out loud on anything else", async () => {
  answer = { status: 404 };
  expect(await dosinex.cv("ada@example.com", "gone")).toBeNull();
  expect(await dosinex.page("ada@example.com", "gone")).toBeNull();
  answer = { status: 401 };
  await expect(dosinex.cv("ada@example.com", "main")).rejects.toThrow("401");
  answer = { status: 200, body: { id: 5 } };
  await expect(dosinex.cv("ada@example.com", "main")).rejects.toThrow();
  answer = { status: 302, location: "http://127.0.0.1:1/" };
  await expect(dosinex.list("ada@example.com")).rejects.toThrow();
});
