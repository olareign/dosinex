import "server-only";
import { ExtensionId, UNPACKED_EXTENSION_ID } from "@dosinex/recall/extension";
import { z } from "zod";

const Env = z.object({
  RECALL_API_URL: z.url("RECALL_API_URL is required (the address of Recall's API)"),
  RECALL_WEB_SECRET: z
    .string({ error: "RECALL_WEB_SECRET is required" })
    .min(32, "RECALL_WEB_SECRET must be at least 32 characters"),
  DOSINEX_URL: z.url().default("https://dosinex.com"),
  /** The same list as on the API: the extensions that may take part in a call. */
  RECALL_EXTENSION_IDS: z
    .string()
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .pipe(z.array(ExtensionId))
    .transform((ids) => (ids.length ? ids : [UNPACKED_EXTENSION_ID])),
  DEMO_ENABLED: z
    .enum(["true", "false", ""])
    .default("false")
    .transform((v) => v === "true"),
});
export type Env = z.infer<typeof Env>;

/** Throws one error naming every problem, never the values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const r = Env.safeParse(source);
  if (r.success) return r.data;
  throw new Error(
    `Invalid configuration: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
  );
}
let cached: Env | undefined;
export const env = (): Env => (cached ??= parseEnv(process.env));
