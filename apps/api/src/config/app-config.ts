import { Global, Injectable, Module } from "@nestjs/common";
import { z } from "zod";
import { GoogleKey } from "../visitors/google-analytics.js";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

/**
 * Every setting the API reads, checked once at start-up. A missing credential stops the server with a message naming
 * it, and the console mail used in development is refused in production.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().default(3007),
    // The web app's address: allowed by CORS, and used to build links in emails.
    WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
    PUBLIC_WEB_URL: z.string().url().default("http://localhost:3000"),
    /** Where Recall's own pages live, for the links and the logo in its emails. */
    RECALL_URL: z.url({ protocol: /^https?$/ }).default("https://recall.dosinex.com"),
    // Neon: the pooled string for the server, the direct one for migrations (the advisory lock needs a real session).
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required (the Neon pooled connection string)"),
    MIGRATION_DATABASE_URL: z.string().optional(),
    // Redis for BullMQ (Render Key Value). Without it the API serves health only and runs no jobs.
    REDIS_URL: z
      .string()
      .regex(/^rediss?:\/\/[^\s]+$/, "REDIS_URL must be a redis:// or rediss:// address only (not a redis-cli command)")
      .optional(),
    JOBS_ENABLED: flag,
    // Shared with the web server only: it signs a short-lived token naming the signed-in person for each request.
    INTERNAL_API_SECRET: z
      .string()
      .min(32, "INTERNAL_API_SECRET must be at least 32 characters (openssl rand -hex 32)"),
    // Shared with Dosinex Recall's servers only. Without it, the endpoints Recall reads CVs from answer 404.
    RECALL_SHARED_SECRET: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || undefined)
      .refine(
        (v) => !v || v.length >= 32,
        "RECALL_SHARED_SECRET must be at least 32 characters (openssl rand -hex 32)",
      ),
    // Paystack secret key (sk_live_ in production). Without it, checkouts answer "payments are off" instead of failing.
    PAYSTACK_SECRET_KEY: z.string().trim().optional(),
    // "true" lets a sk_test_ key run in production while the owner reviews payments end to end. Off by default.
    PAYSTACK_ALLOW_TEST_KEY: flag,
    EMAIL_TYPE: z.enum(["off", "console", "resend"]).default("off"),
    RESEND_API_KEY: z.string().optional(),
    RESEND_FROM: z.string().optional(),
    // Optional: Whisper on Groq turns recorded answers into text. Without it the browser's live transcript is used.
    GROQ_API_KEY: z.string().trim().optional(),
    // Optional: Claude adds notes to camera snapshots ("More than one person in view"). Off without it.
    ANTHROPIC_API_KEY: z.string().trim().optional(),
    // Optional: a Google service account key (the whole JSON file, or that in base64) that may only read Analytics.
    // Without it the admin's Visitors page says it is not connected.
    GOOGLE_ANALYTICS_KEY: z.string().trim().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_TYPE === "resend" && (!env.RESEND_API_KEY || !env.RESEND_FROM))
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "EMAIL_TYPE=resend needs RESEND_API_KEY and RESEND_FROM",
      });
    if (env.NODE_ENV === "production" && env.EMAIL_TYPE === "console")
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_TYPE"],
        message: "Console email is for development; use resend or off in production",
      });
    if (env.JOBS_ENABLED && !env.REDIS_URL)
      ctx.addIssue({ code: "custom", path: ["REDIS_URL"], message: "JOBS_ENABLED=true needs REDIS_URL" });
  });

export type Env = z.infer<typeof envSchema>;

/**
 * The Paystack key when it can be used: shaped like a secret key, and a live key in production (a test key there
 * would take "payments" that never reach the bank). Otherwise payments are off, loudly, and the rest keeps working.
 */
export function usablePaystackKey(nodeEnv: string, key: string | undefined, allowTest = false): string | undefined {
  if (!key) return undefined;
  if (!/^sk_(live|test)_[A-Za-z0-9]+$/.test(key)) {
    console.error("[config] PAYSTACK_SECRET_KEY does not look like a Paystack secret key; payments are OFF");
    return undefined;
  }
  if (nodeEnv === "production" && key.startsWith("sk_test_")) {
    if (allowTest) {
      console.warn(
        "[config] PAYSTACK_SECRET_KEY is a TEST key in production (PAYSTACK_ALLOW_TEST_KEY=true): no real money moves",
      );
      return key;
    }
    console.error("[config] PAYSTACK_SECRET_KEY is a test key in production; payments are OFF");
    return undefined;
  }
  return key;
}

/** The key as Google's file holds it. A damaged one switches the visitor figures off and leaves everything else running. */
export function readGoogleKey(raw: string | undefined): GoogleKey | null {
  if (!raw) return null;
  try {
    const text = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    return GoogleKey.parse(JSON.parse(text));
  } catch {
    console.error("[config] GOOGLE_ANALYTICS_KEY is not a Google service account key; visitor figures are OFF");
    return null;
  }
}

/** Parses the environment, or throws one error listing every problem (never the values themselves). */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${problems}`);
  }
  return parsed.data;
}

@Injectable()
export class AppConfig {
  readonly env: Env = loadEnv();
}

@Global()
@Module({ providers: [AppConfig], exports: [AppConfig] })
export class AppConfigModule {}
