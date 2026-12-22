import "server-only";
import { AdminCode, type AdminCapability } from "@dosinex/shared";
import { revalidatePath } from "next/cache";
import { auth, requireAdmin } from "@/lib/admin-session";
import type { AdminRecord } from "@/lib/store/admins";
import { SiteError } from "@/lib/site";

/*
 * What every admin Server Action goes through. An action can be called without ever loading a page, so each one names the
 * capability it needs, and a risky one also needs a fresh code from the person's authenticator app.
 */

export type AdminResult = { ok: true; message?: string } | { ok: false; error: string };

type Refused = { ok: false; error: string };

export const INVALID: Refused = { ok: false, error: "Something was missing. Refresh the page and try again." };

export async function guarded<R extends { ok: boolean }>(
  capability: AdminCapability,
  run: (admin: AdminRecord) => Promise<R>,
): Promise<R | Refused> {
  const admin = await requireAdmin(capability);
  try {
    const result = await run(admin);
    if (result.ok) revalidatePath("/admin", "layout");
    return result;
  } catch (err) {
    if (err instanceof SiteError)
      return { ok: false, error: err.code === "NOT_FOUND" ? "That no longer exists." : "Could not do that." };
    throw err;
  }
}

/** Null when the code was right; otherwise what to tell the person. Call it last, after every other check has passed. */
export async function codeProblem(admin: AdminRecord, code: unknown): Promise<string | null> {
  const parsed = AdminCode.safeParse(code);
  if (!parsed.success) return "Type all 6 digits from your app.";
  const result = await auth()?.confirm(admin, parsed.data);
  if (!result) return "The admin console is not set up on this server.";
  if (result.ok) return null;
  if (result.reason === "paused") return "Too many wrong codes. Wait 15 minutes, then try again.";
  if (result.reason === "used") return "That code was already used. Wait for the next one in your app.";
  return "That code isn't right. Check your app and try again.";
}
