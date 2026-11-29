import "server-only";
import { templateById } from "@/content/assessment-templates";
import type { AnswerValue, ItemInput } from "@/content/assessments";
import type { Scene } from "@/content/design-scene";
import type { SystemMap } from "@/content/system-design";
import { DEMO_EMAIL_DOMAIN } from "@/content/demo-seed";
import { checkoutSvg, stillSvg, toneWav } from "./demo-media";
import { finishAttempt } from "./hiring";
import { hiring, recruiters } from "./store";

/*
 * The demo's task assessments (Phase B and C), so every new kind can be tried end to end from the screens:
 * - Zainab submitted the Software developer check under strict checks (camera and screen stills, one noted), with
 *   two coding answers, a system design and a second reviewer who disagrees with the owner on the design.
 * - Amaka submitted the Product design check: a two-screen prototype, pins on the checkout screen, a voice answer.
 * - Chidi submitted the Front-end developer check owned by the demo's second recruiter, who shared it with the demo
 *   recruiter to review ("Shared with you to mark").
 * - Tolu has open invitations to all four task checks, passed "Payments API basics" (a hidden "Skill checked" badge to
 *   show), and has one practice attempt.
 * Everything goes through the real stores and the real scoring, like the rest of the demo.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEMO_REVIEWER_EMAIL = `reviewer@${DEMO_EMAIL_DOMAIN}`;

type Roles = { backend: string; finance: string; roads: string; trainee: string };

const VAT_JS =
  "function totalWithVat(amount, ratePercent) {\n  return Math.round(amount * (1 + ratePercent / 100));\n}\n";
const COUNT_PY =
  'def countByStatus(orders):\n    counts = {}\n    for o in orders:\n        counts[o["status"]] = counts.get(o["status"], 0) + 1\n    return counts\n';
const NAIRA_TS =
  'function formatNaira(kobo: number): string {\n  // Two decimals; the commas are still to do.\n  return "₦" + (kobo / 100).toFixed(2);\n}\n';

const SHOP_MAP: SystemMap = {
  nodes: [
    { id: "n1", part: "client", label: "Shop app", x: 120, y: 380 },
    { id: "n2", part: "gateway", label: "API gateway", x: 330, y: 380 },
    { id: "n3", part: "service", label: "Orders service", x: 540, y: 380 },
    { id: "n4", part: "database", label: "Orders DB", x: 760, y: 260 },
    { id: "n5", part: "queue", label: "Receipts queue", x: 760, y: 500 },
    { id: "n6", part: "worker", label: "Email worker", x: 960, y: 500 },
    { id: "n7", part: "external", label: "Email provider", x: 960, y: 660 },
    { id: "n8", part: "cache", label: "Product cache", x: 540, y: 180 },
  ],
  edges: [
    { id: "e1", from: "n1", to: "n2", label: "HTTPS" },
    { id: "e2", from: "n2", to: "n3", label: "" },
    { id: "e3", from: "n3", to: "n4", label: "save order" },
    { id: "e4", from: "n3", to: "n5", label: "order placed" },
    { id: "e5", from: "n5", to: "n6", label: "" },
    { id: "e6", from: "n6", to: "n7", label: "send receipt" },
    { id: "e7", from: "n3", to: "n8", label: "prices" },
  ],
};

const shape = (
  o: Partial<Scene["shapes"][number]> & Pick<Scene["shapes"][number], "id" | "frame" | "kind" | "x" | "y" | "w" | "h">,
) => ({
  name: "",
  fill: "#e8eef9",
  stroke: "transparent",
  strokeWidth: 0,
  radius: 0,
  opacity: 1,
  text: "",
  fontSize: 16,
  fontWeight: 400 as const,
  align: "left" as const,
  color: "#111827",
  hidden: false,
  locked: false,
  link: "",
  ...o,
});

const SIGN_IN: Scene = {
  frames: [
    { id: "f1", name: "Sign in", w: 390, h: 844, fill: "#ffffff" },
    { id: "f2", name: "Forgot password", w: 390, h: 844, fill: "#ffffff" },
  ],
  shapes: [
    shape({ id: "s1", frame: "f1", kind: "ellipse", x: 163, y: 96, w: 64, h: 64, fill: "#4338ca" }),
    shape({
      id: "s2",
      frame: "f1",
      kind: "text",
      x: 24,
      y: 188,
      w: 342,
      h: 40,
      fill: "transparent",
      text: "Welcome back",
      fontSize: 28,
      fontWeight: 700,
      align: "center",
    }),
    shape({
      id: "s3",
      frame: "f1",
      kind: "text",
      x: 24,
      y: 232,
      w: 342,
      h: 24,
      fill: "transparent",
      text: "Sign in to see your savings",
      color: "#475569",
      align: "center",
    }),
    shape({
      id: "s4",
      frame: "f1",
      kind: "input",
      x: 24,
      y: 300,
      w: 342,
      h: 52,
      fill: "#ffffff",
      stroke: "#94a3b8",
      strokeWidth: 1,
      radius: 12,
      text: "Email address",
    }),
    shape({
      id: "s5",
      frame: "f1",
      kind: "input",
      x: 24,
      y: 368,
      w: 342,
      h: 52,
      fill: "#ffffff",
      stroke: "#94a3b8",
      strokeWidth: 1,
      radius: 12,
      text: "Password",
    }),
    shape({
      id: "s6",
      frame: "f1",
      kind: "text",
      x: 200,
      y: 432,
      w: 166,
      h: 24,
      fill: "transparent",
      text: "Forgot password?",
      color: "#4338ca",
      fontWeight: 600,
      align: "right",
      link: "f2",
      name: "Forgot link",
    }),
    shape({
      id: "s7",
      frame: "f1",
      kind: "button",
      x: 24,
      y: 720,
      w: 342,
      h: 56,
      fill: "#4338ca",
      color: "#ffffff",
      radius: 14,
      text: "Sign in",
      fontWeight: 600,
      align: "center",
      name: "Sign-in button",
    }),
    shape({
      id: "s8",
      frame: "f2",
      kind: "text",
      x: 24,
      y: 120,
      w: 342,
      h: 40,
      fill: "transparent",
      text: "Reset your password",
      fontSize: 26,
      fontWeight: 700,
    }),
    shape({
      id: "s9",
      frame: "f2",
      kind: "text",
      x: 24,
      y: 168,
      w: 342,
      h: 48,
      fill: "transparent",
      text: "We will email you a link that works for 24 hours.",
      color: "#475569",
    }),
    shape({
      id: "s10",
      frame: "f2",
      kind: "input",
      x: 24,
      y: 240,
      w: 342,
      h: 52,
      fill: "#ffffff",
      stroke: "#94a3b8",
      strokeWidth: 1,
      radius: 12,
      text: "Email address",
    }),
    shape({
      id: "s11",
      frame: "f2",
      kind: "button",
      x: 24,
      y: 720,
      w: 342,
      h: 56,
      fill: "#4338ca",
      color: "#ffffff",
      radius: 14,
      text: "Send the link",
      fontWeight: 600,
      align: "center",
    }),
    shape({
      id: "s12",
      frame: "f2",
      kind: "text",
      x: 24,
      y: 790,
      w: 342,
      h: 24,
      fill: "transparent",
      text: "Back to sign in",
      color: "#4338ca",
      fontWeight: 600,
      align: "center",
      link: "f1",
    }),
  ],
};

export async function seedTaskAssessments(r: string, roles: Roles, P: (key: string) => string, now: Date) {
  // Opened four days ago, so every attempt below starts inside the window.
  const opens = new Date(now.getTime() - 4 * DAY_MS);
  const closes = new Date(now.getTime() + 7 * DAY_MS);

  const create = async (
    owner: string,
    role: string,
    title: string,
    minutes: number,
    items: ItemInput[],
    extra: { strict?: { camera?: boolean; screen?: boolean }; badge?: string } = {},
  ) => {
    const id = crypto.randomUUID();
    const total = items.reduce((s, it) => s + it.points, 0);
    await hiring().createAssessment(
      owner,
      role,
      {
        id,
        title,
        instructions: "Work through each task. It saves as you go.",
        timeLimitMin: minutes,
        passMark: Math.round(total * 0.6),
        onePerScreen: true,
      },
      new Date(now.getTime() - 3 * DAY_MS),
    );
    if (extra.strict || extra.badge) await hiring().setStrict(owner, id, extra.strict ?? {}, extra.badge ?? "", now);
    const ids = items.map(() => crypto.randomUUID());
    for (const [k, it] of items.entries()) await hiring().putItem(owner, id, { ...it, id: ids[k]!, position: k });
    return { id, ids };
  };
  const send = async (owner: string, assessmentId: string, keys: string[]) => {
    const ids = keys.map(() => crypto.randomUUID());
    await hiring().schedule(owner, assessmentId, {
      opensAt: opens.toISOString(),
      closesAt: closes.toISOString(),
      message: "This is the next step for the role. Take it when you are ready.",
      reminderHours: 24,
      slugs: keys.map(P),
      ids,
      since: new Date(0),
      limit: 1000,
      now: new Date(now.getTime() - 4 * DAY_MS),
    });
    return Object.fromEntries(keys.map((k, i) => [k, ids[i]!])) as Record<string, string>;
  };
  const take = async (
    key: string,
    invite: string,
    itemIds: string[],
    answers: (AnswerValue | null)[],
    startedAt: Date,
  ) => {
    await hiring().respond(P(key), invite, true, startedAt);
    await hiring().start(P(key), invite, startedAt);
    await hiring().logEvent(invite, "started", "", startedAt);
    for (const [k, v] of answers.entries())
      if (v) await hiring().saveAnswer(invite, itemIds[k]!, v, new Date(startedAt.getTime() + (k + 1) * 4 * 60_000));
  };

  // The second recruiter, who reviews with the demo recruiter (and shares one assessment the other way).
  await recruiters().create({
    email: DEMO_REVIEWER_EMAIL,
    name: "Femi Bakare",
    company: "Brightpath Talent (demo)",
    createdAt: now.toISOString(),
    trialUntil: new Date(now.getTime() + 3650 * DAY_MS).toISOString(),
    isDemo: true,
  });

  // ── Software developer check: strict checks, code, system design, two reviewers ──
  const dev = templateById("software-developer")!;
  const d = await create(r, roles.backend, dev.title, dev.timeLimitMin, dev.items, {
    strict: { camera: true, screen: true },
    badge: "Backend fundamentals",
  });
  await hiring().addReviewer(r, d.id, DEMO_REVIEWER_EMAIL, now);
  const dInv = await send(r, d.id, ["tolu", "zainab"]);
  const dStart = new Date(now.getTime() - 26 * 60 * 60 * 1000);
  await take(
    "zainab",
    dInv.zainab!,
    d.ids,
    [{ choice: [1] }, { code: VAT_JS, lang: "javascript" }, { code: COUNT_PY, lang: "python" }, { map: SHOP_MAP }],
    dStart,
  );
  for (let k = 0; k < 6; k++) {
    const at = new Date(dStart.getTime() + k * 2 * 60_000);
    await hiring().putMedia(
      {
        id: crypto.randomUUID(),
        inviteId: dInv.zainab!,
        itemId: null,
        kind: "camera",
        mime: "image/svg+xml",
        seconds: 0,
        bytes: stillSvg("camera", k + 1, k === 3 ? "phone" : ""),
        transcript: "",
        transcriptSource: "",
        flags: k === 3 ? ["A phone is visible"] : [],
      },
      at,
    );
    await hiring().putMedia(
      {
        id: crypto.randomUUID(),
        inviteId: dInv.zainab!,
        itemId: null,
        kind: "screen",
        mime: "image/svg+xml",
        seconds: 0,
        bytes: stillSvg("screen", k + 1),
        transcript: "",
        transcriptSource: "",
        flags: [],
      },
      new Date(at.getTime() + 1000),
    );
  }
  await hiring().logEvent(dInv.zainab!, "blur", "4 seconds", new Date(dStart.getTime() + 9 * 60_000));
  const dEnd = new Date(dStart.getTime() + 41 * 60_000);
  await finishAttempt(dInv.zainab!, false, dEnd);
  // The owner marks the design low, then the second reviewer marks it high: the owner is asked to decide.
  await hiring().addMark(
    dInv.zainab!,
    d.ids[3]!,
    { points: 4, source: "recruiter", comment: "No retries shown on the worker" },
    new Date(dEnd.getTime() + 2 * 60 * 60 * 1000),
  );
  await hiring().addMark(
    dInv.zainab!,
    d.ids[3]!,
    {
      points: 9,
      source: "recruiter",
      comment: "Queue and worker are right; retries are implied",
      by: DEMO_REVIEWER_EMAIL,
    },
    new Date(dEnd.getTime() + 3 * 60 * 60 * 1000),
  );
  await hiring().addPin(
    dInv.zainab!,
    d.ids[3]!,
    DEMO_REVIEWER_EMAIL,
    0.5,
    0.5,
    "Good split between saving the order and sending the email.",
    crypto.randomUUID(),
    new Date(dEnd.getTime() + 3 * 60 * 60 * 1000),
  );

  // ── Product design check: studio prototype, critique pins, a voice answer ──
  const des = templateById("product-designer")!;
  const g = await create(r, roles.trainee, des.title, des.timeLimitMin, des.items, { badge: "Product design" });
  await hiring().putFile(
    {
      id: crypto.randomUUID(),
      itemId: g.ids[1]!,
      inviteId: null,
      name: "checkout-screen.svg",
      mime: "image/svg+xml",
      bytes: checkoutSvg(),
    },
    now,
  );
  const gInv = await send(r, g.id, ["tolu", "amaka"]);
  const gStart = new Date(now.getTime() - 30 * 60 * 60 * 1000);
  const voiceId = crypto.randomUUID();
  const transcript =
    "On a savings app we had a transfer screen where people kept tapping the wrong account. When I watched five people use it, three of them scrolled past the account name because it was small and grey. I moved the account name to the top in large type, added the last four digits, and put a confirm step before money moves. Wrong transfers dropped to almost none in the next month.";
  await take(
    "amaka",
    gInv.amaka!,
    g.ids,
    [
      { scene: SIGN_IN },
      {
        pins: [
          {
            x: 0.28,
            y: 0.86,
            note: "The Pay now button is grey and small at the bottom, while Continue shopping is the bright one. Make Pay the one primary button, full width.",
          },
          {
            x: 0.3,
            y: 0.565,
            note: "The total is tiny and says delivery is calculated later. Show the full total with delivery before asking for the card.",
          },
          {
            x: 0.5,
            y: 0.37,
            note: "Card fields have no labels, only placeholders that vanish. Add labels above each field.",
          },
        ],
      },
      { mediaId: voiceId, transcript: "", takes: 2 },
    ],
    gStart,
  );
  await hiring().putMedia(
    {
      id: voiceId,
      inviteId: gInv.amaka!,
      itemId: g.ids[2]!,
      kind: "recording",
      mime: "audio/wav",
      seconds: 3,
      bytes: toneWav(3),
      transcript,
      transcriptSource: "whisper",
    },
    new Date(gStart.getTime() + 14 * 60_000),
  );
  await finishAttempt(gInv.amaka!, false, new Date(gStart.getTime() + 38 * 60_000));
  await hiring().addPin(
    gInv.amaka!,
    g.ids[0]!,
    r,
    0.5,
    0.88,
    "[f1] Strong primary button, easy to reach with a thumb.",
    crypto.randomUUID(),
    new Date(gStart.getTime() + 26 * 60 * 60 * 1000),
  );

  // ── Front-end developer check, owned by the second recruiter and shared with the demo recruiter ──
  const feRole = crypto.randomUUID();
  await hiring().createRole(
    DEMO_REVIEWER_EMAIL,
    feRole,
    { title: "Front-end developer", place: "Remote", brief: "React and CSS, phone-first" },
    new Date(now.getTime() - 4 * DAY_MS),
  );
  await hiring().addMember(
    DEMO_REVIEWER_EMAIL,
    feRole,
    P("chidi"),
    "contacted",
    "",
    new Date(now.getTime() - 4 * DAY_MS),
  );
  const fe = templateById("frontend-developer")!;
  const f = await create(DEMO_REVIEWER_EMAIL, feRole, fe.title, fe.timeLimitMin, fe.items);
  await hiring().addReviewer(DEMO_REVIEWER_EMAIL, f.id, r, now);
  const fInv = await send(DEMO_REVIEWER_EMAIL, f.id, ["chidi"]);
  const fStart = new Date(now.getTime() - 20 * 60 * 60 * 1000);
  await take(
    "chidi",
    fInv.chidi!,
    f.ids,
    [
      {
        files: {
          html: '<article class="card">\n  <h2>Plus</h2>\n  <p class="price"><b>₦4,500</b> / month</p>\n  <ul>\n    <li>Unlimited projects</li>\n    <li>Custom domain</li>\n    <li>Priority support</li>\n  </ul>\n  <button>Choose Plus</button>\n</article>\n',
          css: '.card {\n  font-family: system-ui, sans-serif;\n  max-width: 340px;\n  margin: 24px auto;\n  padding: 20px;\n  border: 1px solid #e2e8f0;\n  border-radius: 16px;\n}\n.price b { font-size: 32px; }\nul { list-style: none; padding: 0; }\nli::before { content: "✓ "; color: #15803d; font-weight: 700; }\nli { padding: 6px 0; }\nbutton {\n  width: 100%;\n  min-height: 48px;\n  border: 0;\n  border-radius: 12px;\n  background: #4338ca;\n  color: #fff;\n  font-size: 16px;\n  font-weight: 600;\n}\n',
          js: 'document.querySelector("button").addEventListener("click", () => { document.querySelector("button").textContent = "Chosen ✓"; });\n',
        },
      },
      { code: NAIRA_TS, lang: "typescript" },
    ],
    fStart,
  );
  await finishAttempt(fInv.chidi!, false, new Date(fStart.getTime() + 33 * 60_000));

  // ── Customer support check: an open video question for Tolu ──
  const sup = templateById("customer-support")!;
  const s = await create(r, roles.trainee, sup.title, sup.timeLimitMin, sup.items);
  await send(r, s.id, ["tolu"]);

  // ── A passed check with a skill badge for Tolu (hidden until shown), and a practice attempt ──
  const quick: ItemInput[] = [
    {
      section: "",
      kind: "single",
      prompt: "A payment provider sends the same webhook twice. What keeps the order from being paid twice?",
      options: [
        "Ignore webhooks",
        "Record the provider reference once, inside the transaction",
        "Sleep for a second",
        "Email support",
      ],
      answerKey: { options: [1] },
      guide: [],
      points: 3,
    },
    {
      section: "",
      kind: "truefalse",
      prompt: "Money should be stored in the smallest unit (kobo) as a whole number.",
      options: [],
      answerKey: { truth: true },
      guide: [],
      points: 3,
    },
    {
      section: "",
      kind: "single",
      prompt: "Which status code fits a request that is valid but repeats an idempotency key with a different body?",
      options: ["200", "409", "500", "302"],
      answerKey: { options: [1] },
      guide: [],
      points: 3,
    },
  ];
  const b = await create(r, roles.backend, "Payments API basics", 15, quick, { badge: "Payments APIs" });
  const bInv = await send(r, b.id, ["tolu"]);
  const bStart = new Date(now.getTime() - 3 * DAY_MS);
  await take("tolu", bInv.tolu!, b.ids, [{ choice: [1] }, { truth: true }, { choice: [1] }], bStart);
  await finishAttempt(bInv.tolu!, false, new Date(bStart.getTime() + 9 * 60_000));
  await hiring().addPractice(P("tolu"), {
    id: crypto.randomUUID(),
    templateId: "workplace",
    score: 4,
    max: 5,
    at: new Date(now.getTime() - 2 * DAY_MS).toISOString(),
  });
}
