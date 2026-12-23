"use server";

import { describeChanges, PlatformSettings } from "@dosinex/shared";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-session";
import { SETTINGS_TAG } from "@/lib/plans";
import { platformSettings } from "@/lib/store";
import { codeProblem, guarded, INVALID, type AdminResult } from "./guard";

/** Prices, plan limits and feature switches. Owner only, with a fresh code, and every change goes into history. */
export async function savePlansAction(value: unknown, version: unknown, code: unknown): Promise<AdminResult> {
  await requireAdmin("plans.manage");
  const settings = PlatformSettings.safeParse(value);
  const seen = z.number().int().min(0).safeParse(version);
  if (!settings.success || !seen.success) return INVALID;
  return guarded("plans.manage", async (admin): Promise<AdminResult> => {
    const stale = "Someone else saved while you were editing. Reload the page and make your change again.";
    const current = await platformSettings().read();
    if (current.version !== seen.data) return { ok: false, error: stale };
    const changes = describeChanges(current.settings, settings.data);
    if (changes.length === 0) return { ok: false, error: "Nothing has changed." };
    const problem = await codeProblem(admin, code);
    if (problem) return { ok: false, error: problem };
    const actor = { id: admin.id, name: admin.name, email: admin.email };
    if (!(await platformSettings().save(settings.data, seen.data, actor, changes.join("; "), new Date())))
      return { ok: false, error: stale };
    revalidateTag(SETTINGS_TAG, { expire: 0 });
    // Pricing shows on the public pages too.
    revalidatePath("/", "layout");
    return { ok: true, message: "Saved. It applies now." };
  });
}
