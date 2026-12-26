import { signToken } from "@dosinex/recall/tokens";
import { expect, type Page } from "@playwright/test";

/** The stand-in for Dosinex knows everyone by this password, except those who made an account in a test. */
export const PASSWORD = "correct horse";

/** Signs in on whichever Recall page is asking. */
export async function signIn(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/**
 * Brings someone in without the form, for tests about something else. The form stops people after a few tries, as it
 * should, and a whole suite would run into that.
 */
export async function enter(page: Page, email: string) {
  const state = "s".repeat(32);
  const token = signToken({ aud: "recall-handoff", sub: email, name: "Ada Obi", state, secret: "x".repeat(40) });
  const r = await fetch("http://localhost:3117/v1/auth/handoff", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-recall-web": "e".repeat(40) },
    body: JSON.stringify({ token, state }),
  });
  expect(r.status).toBe(201);
  const session = ((await r.json()) as { token: string }).token;
  await page
    .context()
    .addCookies([
      { name: "recall_session", value: session, url: "http://localhost:3110", httpOnly: true, sameSite: "Lax" },
    ]);
  await page.goto("http://localhost:3110/home");
}
