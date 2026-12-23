import "server-only";
import { z } from "zod";

const Env = z.object({
  RECALL_API_URL: z.url("RECALL_API_URL is required (the address of Recall's API)"),
  RECALL_WEB_SECRET: z
    .string({ error: "RECALL_WEB_SECRET is required" })
    .min(32, "RECALL_WEB_SECRET must be at least 32 characters"),
  DOSINEX_URL: z.url().default("https://dosinex.com"),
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
