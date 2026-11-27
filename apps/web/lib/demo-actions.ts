"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, signIn, signOut } from "./auth";
import { demoEnabled, resetDemo, type DemoKind } from "./demo";
import { DEMO_EMAIL_DOMAIN } from "@/content/demo-seed";

const Kind = z.enum(["professional", "recruiter"]);
const landing = (kind: DemoKind) => (kind === "recruiter" ? "/recruit" : "/dashboard");

export type DemoState = { error?: string };

/** Steps into the demo as a professional or a recruiter. Signs out of whatever account was open first. */
export async function enterDemo(_prev: DemoState, formData: FormData): Promise<DemoState> {
  const kind = Kind.safeParse(formData.get("kind"));
  if (!kind.success || !demoEnabled()) return { error: "The demo is not available right now." };
  try {
    await signIn("demo", { kind: kind.data, redirectTo: landing(kind.data) });
  } catch (err) {
    if (err instanceof CredentialsSignin) {
      return {
        error:
          err.code === "too_many_attempts"
            ? "Too many demo visits from this network. Try again in a little while."
            : "The demo is not available right now.",
      };
    }
    if (err instanceof AuthError) return { error: "We couldn't open the demo. Try again in a minute." };
    throw err; // the success redirect
  }
  return {};
}

/** Only for someone already inside the demo. */
async function requireDemoSession(): Promise<boolean> {
  const email = (await auth())?.user?.email?.toLowerCase();
  return Boolean(email?.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) && demoEnabled();
}

/** Demo bar: switch between the professional and the recruiter. */
export async function switchDemo(kind: unknown): Promise<void> {
  const parsed = Kind.safeParse(kind);
  if (!parsed.success || !(await requireDemoSession())) redirect("/login");
  await signIn("demo", { kind: parsed.data, redirectTo: landing(parsed.data) });
}

/** Demo bar: put every demo page, shortlist and enquiry back to how it started. */
export async function resetDemoAction(kind: unknown): Promise<void> {
  const parsed = Kind.safeParse(kind);
  if (!parsed.success || !(await requireDemoSession())) redirect("/login");
  await resetDemo();
  await signIn("demo", { kind: parsed.data, redirectTo: landing(parsed.data) });
}

export async function leaveDemo(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
