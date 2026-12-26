import { ExtensionId, UNPACKED_EXTENSION_ID } from "@dosinex/recall/extension";
import { z } from "zod";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");
const secret = (name: string) =>
  z.string({ error: `${name} is required` }).min(32, `${name} must be at least 32 characters (openssl rand -hex 32)`);

/** An address with no path, such as https://recall.dosinex.com. Empty counts as not set. */
const origin = (name: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v) => v || undefined)
    .pipe(
      z
        .url({
          protocol: /^https?$/,
          error: `${name} must be a full address, such as https://example.com`,
          abort: true,
        })
        .refine((v) => new URL(v).href === `${new URL(v).origin}/`, `${name} must be only the address, with no path`)
        .transform((v) => new URL(v).origin)
        .optional(),
    );

/** Every setting Recall's API reads, checked once at start-up. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().default(3017),
    /** Postgres, or `pglite:memory` / `pglite:<folder>` to run on this computer without a server. */
    DATABASE_URL: z
      .string({ error: "DATABASE_URL is required" })
      .regex(/^(postgres(ql)?:\/\/|pglite:)/, "DATABASE_URL must start with postgres:// (or pglite: in development)"),
    /** Only Recall's web server knows this; requests without it are refused. */
    RECALL_WEB_SECRET: secret("RECALL_WEB_SECRET"),
    /** Shared with Dosinex only: signs hand-overs and Recall's questions to Dosinex. */
    DOSINEX_SHARED_SECRET: secret("DOSINEX_SHARED_SECRET"),
    DOSINEX_API_URL: z.url("DOSINEX_API_URL is required (the address of the Dosinex API)"),
    /** The first people given Recall without a pass, separated by commas. After that the admin dashboard decides. */
    RECALL_TESTERS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ),
    DEMO_ENABLED: flag,
    /** The browser extensions that may ask for access, separated by commas: the stores' ids once it is published. */
    RECALL_EXTENSION_IDS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean),
      )
      .transform((ids) => (ids.length ? ids : [UNPACKED_EXTENSION_ID]))
      .pipe(z.array(ExtensionId)),
    /** Where AI apps reach this API and where they send people to say yes. Without both, nothing can connect. */
    RECALL_API_PUBLIC_URL: origin("RECALL_API_PUBLIC_URL"),
    RECALL_WEB_URL: origin("RECALL_WEB_URL"),
    /** Without a key, questions and feedback come from built-in rules. */
    ANTHROPIC_API_KEY: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || undefined),
    ANTHROPIC_MODEL: z.string().trim().default("claude-sonnet-5-6"),
    /** Without a key, speech is turned into words on the person's own device and the browser reads questions out. */
    ELEVENLABS_API_KEY: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || undefined),
    /** One of ElevenLabs' ready-made voices. */
    ELEVENLABS_VOICE_ID: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{10,40}$/, "ELEVENLABS_VOICE_ID must be the id of a voice")
      .default("JBFqnCBsd6RMkjVDRZzb"),
    ELEVENLABS_API_URL: z.url().default("https://api.elevenlabs.io"),
    /** Private storage for videos people keep online (Cloudflare R2). All four, or none: then videos stay on the device. */
    R2_ENDPOINT: z.url().optional(),
    R2_BUCKET: z.string().trim().min(3).optional(),
    R2_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
    R2_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
    /** Requests a minute for one session. */
    RATE_LIMIT: z.coerce.number().int().min(1).default(120),
  })
  .superRefine((env, ctx) => {
    const storage = ["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const;
    const missing = storage.filter((k) => !env[k]);
    if (missing.length && missing.length < storage.length)
      for (const k of missing)
        ctx.addIssue({ code: "custom", path: [k], message: "is missing; video storage needs all four R2 settings" });
    if (env.NODE_ENV === "production" && env.DATABASE_URL.startsWith("pglite:"))
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "pglite is for development; use Postgres in production",
      });
    if (!env.RECALL_API_PUBLIC_URL !== !env.RECALL_WEB_URL)
      ctx.addIssue({
        code: "custom",
        path: [env.RECALL_WEB_URL ? "RECALL_API_PUBLIC_URL" : "RECALL_WEB_URL"],
        message: "set RECALL_API_PUBLIC_URL and RECALL_WEB_URL together, or neither",
      });
    for (const name of ["RECALL_API_PUBLIC_URL", "RECALL_WEB_URL"] as const)
      if (env.NODE_ENV === "production" && env[name]?.startsWith("http:"))
        ctx.addIssue({ code: "custom", path: [name], message: "must start with https:// in production" });
  });
export type Env = z.infer<typeof envSchema>;

/** Parses the settings, or throws one error naming every problem (never the values). */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (parsed.success) return parsed.data;
  throw new Error(
    `Invalid configuration: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
  );
}
export const ENV = Symbol("ENV");
