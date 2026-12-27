import { signToken } from "@dosinex/recall/tokens";
import { expect, type Page } from "@playwright/test";
import { enter } from "./door";
import { test } from "./quiet";

/* Signing up and in on Recall's own pages, with a stand-in for Dosinex, which keeps the passwords. */
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("a person creates an account, comes back and signs in", async ({ page }, info) => {
  // Each screen size makes its own account.
  const email = info.project.name === "phone" ? "hana@example.com" : "new.desktop@example.com";
  await page.goto("/");
  await page.getByRole("link", { name: "Start free" }).first().click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();

  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Type your name")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters")).toBeVisible();
  await expect(page.getByText("Tick the box to agree")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();

  await page.getByLabel("Your name").fill("Hana Musa");
  await expect(page.getByText("Type your name")).toBeHidden();
  await page.getByLabel("Email").fill("not an email");
  await page.getByLabel("Password", { exact: true }).fill("a long password");
  await expect(page.getByText("Type your email like name@example.com")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await expect(page.getByText("Type your email like name@example.com")).toBeHidden();
  await page.getByRole("button", { name: "Show the password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("checkbox").check();
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("heading", { name: "Welcome, Hana" })).toBeVisible();
  const cookie = (await page.context().cookies()).find((c) => c.name === "recall_session")!;
  expect([cookie.httpOnly, cookie.secure, cookie.sameSite]).toEqual([true, true, "Lax"]);
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a long password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Hana" })).toBeVisible();
});

test("a wrong password and a taken email say what to do, and keep what was typed", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("Gina@Example.com");
  // The links under the form line up with its fields, each on one line.
  const edge = async (l: import("@playwright/test").Locator) => (await l.boundingBox())!;
  const field = await edge(page.getByLabel("Email"));
  const [make, forgot] = [
    await edge(page.getByRole("button", { name: "Create an account" })),
    await edge(page.getByRole("button", { name: "Forgot your password?" })),
  ];
  expect(Math.abs(make.x - field.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(forgot.x + forgot.width - field.x - field.width)).toBeLessThanOrEqual(1);
  expect([make.height, forgot.height]).toEqual([44, 44]);
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "do not go together" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("Gina@Example.com");
  expect(page.url()).not.toContain("example.com");
  expect(await fits(page)).toBeLessThanOrEqual(0);

  // Creating an account opens over the page, and closing it brings back what was typed.
  await page.getByRole("button", { name: "Create an account" }).click();
  const box = page.getByRole("dialog", { name: "Create your account" });
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await box.getByLabel("Your name").fill("Gina");
  await box.getByLabel("Email").fill("gina@example.com");
  await box.getByLabel("Password", { exact: true }).fill("another password");
  await box.getByRole("checkbox").check();
  await box.getByRole("button", { name: "Create account" }).click();
  // She has no Recall account yet, so a code goes to her email. She remembers her Dosinex password instead.
  await expect(box.getByRole("status")).toContainText("You already have a Dosinex account");
  await box.getByRole("button", { name: "Sign in with it" }).click();
  await expect(box).toBeHidden();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByLabel("Email")).toHaveValue("Gina@Example.com");
});

test("someone with a Dosinex account signs up on Recall with a password of its own", async ({
  page,
  request,
}, info) => {
  const email = `linked.${info.project.name}.${info.retry}.${info.repeatEachIndex}@example.com`;
  const code = async () =>
    (await (await request.get(`http://localhost:3118/inbox?email=${email}`)).json()).code as string;
  // A network of its own, so the tests together stay under the limit on new accounts from one.
  await page.setExtraHTTPHeaders({ "x-vercel-forwarded-for": `linked-${info.project.name}` });
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Lara Bello");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("only for recall");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("You already have a Dosinex account")).toContainText(email);
  expect(await fits(page)).toBeLessThanOrEqual(0);

  // Going back keeps what was typed.
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await page.getByRole("button", { name: "Create account" }).click();

  const field = page.getByLabel("Code", { exact: true });
  await field.fill("12");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Type the 6 numbers from the email")).toBeVisible();
  const old = await code();
  await field.fill(old === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("That code is wrong or too old")).toBeVisible();
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByText("A new code is on its way")).toBeVisible();
  await field.fill(await code());
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Lara" })).toBeVisible();
});

test("a forgotten password is changed without leaving Recall", async ({ page, request }, info) => {
  const email = `forgot.${info.project.name}@example.com`;
  const inbox = async (who: string) =>
    (await (await request.get(`http://localhost:3118/inbox?email=${who}`)).json()).link as string | null;
  const away: string[] = [];
  page.on("framenavigated", (f) => {
    if (!f.url().startsWith("http://localhost:3110") && f.url() !== "about:blank") away.push(f.url());
  });
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  const box = page.getByRole("dialog", { name: "Forgot your password?" });

  // They remember it after all: back to where they were.
  await box.getByRole("button", { name: "Back to sign in" }).click();
  await expect(box).toBeHidden();
  await expect(page.getByLabel("Email")).toHaveValue(email);

  // Someone with no account is told the same, and gets nothing.
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await expect(box.getByLabel("Email")).toHaveValue(email);
  await box.getByLabel("Email").fill("nobody@example.com");
  await box.getByRole("button", { name: "Send the link" }).click();
  await expect(box.getByRole("status")).toContainText("If nobody@example.com has an account");
  expect(await inbox("nobody@example.com")).toBeNull();
  await box.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await box.getByRole("button", { name: "Send the link" }).click();
  await expect(box.getByRole("status")).toContainText(`If ${email} has an account`);
  expect(await fits(page)).toBeLessThanOrEqual(0);

  const link = (await inbox(email))!;
  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Use at least 10 characters")).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("a brand new password");
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your password is changed")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a brand new password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/home/);

  // The link works once.
  await page.goto(link);
  await page.getByLabel("New password", { exact: true }).fill("yet another password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("already used or is too old")).toBeVisible();
  expect(away).toEqual([]);
});

test("the desktop app opens on signing in, never on the website's front page", async ({ browser }) => {
  const app = await browser.newContext({ userAgent: "Mozilla/5.0 Chrome/140.0 Electron/38.0.0 Safari/537.36" });
  const page = await app.newPage();
  for (const path of ["/", "/home"]) {
    await page.goto(`http://localhost:3110${path}`);
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("heading", { name: "Welcome to Recall" })).toBeVisible();
    await expect(page.getByText("You are signed out")).toBeHidden();
  }
  await app.close();
});

test("a pass from an admin puts its colour on the account, and it goes when the pass ends", async ({ page }, info) => {
  // Each screen size and each try has a person of its own.
  const email = `gift-${info.project.name}-${info.repeatEachIndex}-${info.retry}@example.com`;
  const admin = async (method: string, path: string, body?: object) => {
    const token = signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) });
    const r = await fetch(`http://localhost:3117/v1/admin/people${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body && JSON.stringify(body),
    });
    expect(r.ok).toBe(true);
    return r.json();
  };
  const phone = info.project.name === "phone";
  const corner = page.getByRole("banner").getByRole("link", { name: "Account" });
  await enter(page, email);
  await expect(page.locator(".tag")).toHaveCount(0);

  const { id } = (await admin("GET", `?search=${encodeURIComponent(email)}`)).items[0];
  const gift = { key: `gift-${email}`, days: 30, lasts: 45, liveHours: 12, practices: 6 };
  const { passes } = await admin("POST", `/${id}/passes`, gift);
  await page.goto("/plan");
  await expect(page.getByText("This Gold pass was given to you. There is nothing to pay.")).toBeVisible();
  await expect(page.locator("main .tag")).toHaveText("Gold pass");
  if (phone) await expect(corner).toHaveAccessibleName("Account, Gold pass");
  else await expect(page.locator(".who .tag")).toBeVisible();
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await page.goto("/account");
  await expect(page.locator("main .tag")).toHaveText("Gold pass");
  expect(await fits(page)).toBeLessThanOrEqual(0);

  await admin("POST", `/${id}/passes/${passes[0].id}/end`, {});
  await page.reload();
  await expect(page.getByRole("heading", { name: "Account", level: 1 })).toBeVisible();
  await expect(page.locator(".tag")).toHaveCount(0);
});
