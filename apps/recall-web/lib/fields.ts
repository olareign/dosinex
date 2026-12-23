import type { z } from "zod";

/** The first message for each field, or null when everything is fine. The API checks the same schema again. */
export function fieldErrors(schema: z.ZodType, value: unknown): Record<string, string> | null {
  const r = schema.safeParse(value);
  if (r.success) return null;
  const out: Record<string, string> = {};
  for (const i of r.error.issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}
