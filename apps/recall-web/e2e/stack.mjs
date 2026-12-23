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

// Dosinex: signs in whoever the test says (?as=), then answers Recall's questions about their CVs.
let visitor = "ada@example.com";
createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${DOSINEX}`);
  const json = (status, body) =>
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
  if (url.pathname === "/as") {
    visitor = url.searchParams.get("email");
    return json(200, {});
  }
  if (url.pathname === "/api/recall/open") {
    const token = signToken({
      aud: "recall-handoff",
      sub: visitor,
      name: "Ada Obi",
      state: url.searchParams.get("state") ?? "",
      secret: shared,
    });
    return res.writeHead(302, { Location: `http://localhost:${WEB}/auth/callback?token=${token}` }).end();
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
    RECALL_TESTERS: "ada@example.com,ben@example.com,cara@example.com,dan@example.com",
    RECALL_API_PUBLIC_URL: `http://localhost:${API}`,
    RECALL_WEB_URL: `http://localhost:${WEB}`,
    DEMO_ENABLED: "true",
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
