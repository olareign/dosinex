// Starts Recall's API, its web app and a stand-in for Dosinex for the end-to-end tests. All data is made up and lives
// in memory. Stops everything when it is stopped.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { signToken } from "@dosinex/recall/tokens";

const WEB = 3110,
  API = 3117,
  DOSINEX = 3118;
const web = fileURLToPath(new URL("..", import.meta.url));
const secret = "e".repeat(40),
  shared = "x".repeat(40);
const cv = (id, name, job, company, notes) => ({
  list: { id, name, jobTitle: job, jobCompany: company, updatedAt: "2026-12-12T09:00:00.000Z" },
  facts: {
    id,
    label: name,
    jobTitle: job,
    jobCompany: company,
    headline: "",
    summary: "",
    skills: ["Go", "PostgreSQL"],
    roles: [{ id: "r1", role: "Engineer", company: "Copper Lane", from: "2020", to: "2024", notes }],
    projects: [],
    certifications: [],
    education: [],
  },
});
const CVS = [
  cv("main", "Main CV", "", "", "Built the order service."),
  cv("v1", "Platform engineer", "Platform engineer", "Northline", "Built the order service."),
];

// A tenth of a second of silence.
const SILENCE = Buffer.alloc(44 + 1600);
SILENCE.write("RIFF", 0);
SILENCE.writeUInt32LE(36 + 1600, 4);
SILENCE.write("WAVEfmt ", 8);
SILENCE.writeUInt32LE(16, 16);
SILENCE.writeUInt16LE(1, 20);
SILENCE.writeUInt16LE(1, 22);
SILENCE.writeUInt32LE(8000, 24);
SILENCE.writeUInt32LE(16000, 28);
SILENCE.writeUInt16LE(2, 32);
SILENCE.writeUInt16LE(16, 34);
SILENCE.write("data", 36);
SILENCE.writeUInt32LE(1600, 40);

// Dosinex: checks passwords, emails links to choose a new one, and answers Recall's questions about people's CVs.
const paid = new Map();
// What Paystack answers for a payment. A test changes it with POST /paystack.
let paystack = "success";
// Private storage: keeps files in memory, and takes only what the signed address was made for.
const files = new Map();
// People who made an account in a test. Everyone else is Ada, with the password in door.ts.
const passwords = new Map();
// The link in the last email to each person, as they would find it in their inbox.
const links = new Map();
const codes = new Map();
const read = (req) =>
  new Promise((done) => {
    let sent = "";
    req.on("data", (d) => (sent += d));
    req.on("end", () => done(JSON.parse(sent || "{}")));
  });
const asker = (req) => JSON.parse(Buffer.from(req.headers.authorization.slice(7).split(".")[0], "base64url"));
createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${DOSINEX}`);
  const json = (status, body) =>
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  if (url.pathname === "/inbox") {
    const email = url.searchParams.get("email");
    return json(200, { link: links.get(email) ?? null, code: codes.get(email) ?? null });
  }
  if (url.pathname === "/paystack") {
    paystack = (await read(req)).says;
    return json(200, {});
  }
  if (url.pathname === "/api/recall/forgot") {
    const { aud, sub } = asker(req);
    if (aud !== "recall-forgot") return json(401, {});
    // Nobody there: no email, and the same answer.
    if (!sub.startsWith("nobody")) links.set(sub, `http://localhost:${WEB}/new-password?token=for-${sub}`);
    return res.writeHead(202).end();
  }
  if (url.pathname === "/api/recall/new-password") {
    const { token, password } = await read(req);
    const email = String(token).replace(/^for-/, "");
    if (!links.delete(email)) return res.writeHead(410).end();
    passwords.set(email, password);
    return res.writeHead(204).end();
  }
  if (url.pathname.startsWith("/bucket/")) {
    res.setHeader("Access-Control-Allow-Origin", `http://localhost:${WEB}`);
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.setHeader("Access-Control-Allow-Methods", "PUT, GET");
    if (req.method === "OPTIONS") return res.writeHead(204).end();
    if (!url.searchParams.get("X-Amz-Signature") && !req.headers.authorization) return res.writeHead(403).end();
    if (req.method === "PUT") {
      const parts = [];
      req.on("data", (d) => parts.push(d));
      return req.on("end", () => {
        files.set(url.pathname, { type: req.headers["content-type"], data: Buffer.concat(parts) });
        res.writeHead(200).end();
      });
    }
    if (req.method === "DELETE") {
      files.delete(url.pathname);
      return res.writeHead(204).end();
    }
    const file = files.get(url.pathname);
    if (!file) return res.writeHead(404).end();
    const saveAs = url.searchParams.get("response-content-disposition");
    res.writeHead(200, {
      "Content-Type": file.type,
      "Content-Length": file.data.length,
      ...(saveAs && { "Content-Disposition": saveAs }),
    });
    return res.end(req.method === "HEAD" ? undefined : file.data);
  }
  // ElevenLabs: a pass for the listener, and a short silent sound for a question.
  if (url.pathname === "/v1/single-use-token/realtime_scribe") return json(200, { token: "sutkn_test" });
  if (url.pathname.startsWith("/v1/text-to-speech/"))
    return res.writeHead(200, { "Content-Type": "audio/wav" }).end(SILENCE);
  const account = /^\/v1\/recall\/accounts\/(sign-in|sign-up)$/.exec(url.pathname)?.[1];
  if (account) {
    const email = asker(req).sub;
    const { name = "", password, state, confirmed } = await read(req);
    if (account === "sign-up") {
      const known = passwords.has(email) || email === "gina@example.com" || email.startsWith("linked.");
      if (known && !confirmed && password !== (passwords.get(email) ?? "correct horse")) return json(409, {});
      passwords.set(email, password);
    }
    const right = password === (passwords.get(email) ?? "correct horse");
    const who = passwords.has(email) ? name : "Ada Obi";
    return json(200, {
      pass: right ? signToken({ aud: "recall-handoff", sub: email, name: who, state, secret: shared }) : null,
    });
  }
  // Dosinex writes and sends the emails. Here it only says it did.
  if (url.pathname === "/v1/recall/letters") {
    const { kind, code } = await read(req);
    if (kind === "code") codes.set(asker(req).sub, code);
    return json(200, { state: "sent" });
  }
  // Paystack, by way of Dosinex: it opens a page, and the money has arrived the first time anyone asks.
  if (url.pathname.startsWith("/v1/recall/payments")) {
    let sent = "";
    req.on("data", (d) => (sent += d));
    return req.on("end", () => {
      const { reference, amountKobo, back } = JSON.parse(sent);
      if (url.pathname.endsWith("/check"))
        return json(200, {
          status: paystack,
          amountKobo: paid.get(reference),
          currency: "NGN",
          reference,
          providerId: "1",
        });
      paid.set(reference, amountKobo);
      json(200, { url: `https://checkout.paystack.test/?back=${encodeURIComponent(back)}` });
    });
  }
  if (url.pathname === "/v1/recall/me/cvs")
    return json(200, { page: { slug: "ada-obi", name: "Ada Obi" }, cvs: CVS.map((c) => c.list) });
  const one = CVS.find((c) => url.pathname === `/v1/recall/me/cvs/${c.list.id}`);
  return one ? json(200, one.facts) : json(404, {});
}).listen(DOSINEX);

const run = (cwd, args, env) => {
  const p = spawn(process.execPath, args, {
    cwd,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env },
    stdio: "inherit",
  });
  p.on("exit", (code) => process.exit(code ?? 1));
  return p;
};
const running = [
  run(`${web}../recall-api`, ["dist/main.js"], {
    NODE_ENV: "test",
    PORT: String(API),
    DATABASE_URL: "pglite:memory",
    RECALL_WEB_SECRET: secret,
    DOSINEX_SHARED_SECRET: shared,
    DOSINEX_API_URL: `http://localhost:${DOSINEX}`,
    RECALL_TESTERS:
      "ada@example.com,ben@example.com,cara@example.com,dan@example.com,efe@example.com,femi@example.com,gina@example.com,hana@example.com",
    RECALL_API_PUBLIC_URL: `http://localhost:${API}`,
    RECALL_WEB_URL: `http://localhost:${WEB}`,
    DEMO_ENABLED: "true",
    ELEVENLABS_API_KEY: "test-voice-key",
    ELEVENLABS_API_URL: `http://localhost:${DOSINEX}`,
    R2_ENDPOINT: `http://localhost:${DOSINEX}`,
    R2_BUCKET: "bucket",
    R2_ACCESS_KEY_ID: "test-id",
    R2_SECRET_ACCESS_KEY: "test-secret",
    RATE_LIMIT: "100000",
  }),
];
for (const s of ["SIGINT", "SIGTERM"])
  process.on(s, () => {
    running.forEach((p) => p.kill("SIGTERM"));
    process.exit(0);
  });
// The tests begin as soon as the web app answers, and its front door opens even while the API is away. So the API first.
while (
  !(await fetch(`http://localhost:${API}/health`).then(
    (r) => r.ok,
    () => false,
  ))
)
  await new Promise((done) => setTimeout(done, 200));
running.push(
  run(web, ["node_modules/next/dist/bin/next", "start", "--port", String(WEB)], {
    NODE_ENV: "production",
    RECALL_API_URL: `http://localhost:${API}`,
    RECALL_WEB_SECRET: secret,
    DOSINEX_URL: `http://localhost:${DOSINEX}`,
    DEMO_ENABLED: "true",
  }),
);
