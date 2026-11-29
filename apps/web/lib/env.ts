import "server-only";
import { z } from "zod";
import { DEFAULT_GROQ_DAILY_LIMIT } from "../content/tailor";
import { parseCloudinaryUrl } from "./cloudinary";

// `.env.example` ships blank values (`KEY=`); a blank optional variable means "not set".
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), schema.optional());

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    UPSTASH_REDIS_REST_URL: z.url(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters (run `npx auth secret`)"),
    AUTH_RESEND_KEY: optional(z.string()),
    RESEND_FROM: optional(z.string()).transform((v) => v ?? "Dosinex <onboarding@resend.dev>"),
    /** Image and document uploads: `cloudinary://<api_key>:<api_secret>@<cloud_name>` from the Cloudinary dashboard. */
    CLOUDINARY_URL: optional(
      z.string().transform((raw, ctx) => {
        const parsed = parseCloudinaryUrl(raw);
        if (!parsed)
          ctx.addIssue({ code: "custom", message: "Must look like cloudinary://<api_key>:<api_secret>@<cloud_name>" });
        return parsed ?? z.NEVER;
      }),
    ),
    /** Screenshot service for project previews; `{url}` is replaced by the encoded link. Defaults to Microlink. */
    SCREENSHOT_URL_TEMPLATE: optional(z.string().includes("{url}")),
    NEXT_PUBLIC_SITE_URL: optional(z.url()),
    /** Postgres (Neon): accounts, sign-in details, enquiries, pages, stats history. Vercel's Neon integration sets it. */
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "Must start with postgres:// or postgresql://"),
    /** The Dosinex API (apps/api), which owns the database and the server rules this app is moving to it. */
    API_URL: optional(z.url()),
    /** Shared with the API only: signs a short-lived token naming the signed-in person on each request. */
    INTERNAL_API_SECRET: optional(z.string().min(32, "INTERNAL_API_SECRET must be at least 32 characters")),
    /** Cloudflare Turnstile (bot check on sign-in and sign-up). Without the secret the check is off. */
    TURNSTILE_SECRET_KEY: optional(z.string().min(10)),
    /** Shared secret for the daily job at /api/cron/stats; Vercel sends it as a bearer token. At least 32 characters. */
    CRON_SECRET: optional(z.string().min(32, "CRON_SECRET must be at least 32 characters")),
    /** AI tailoring of a CV to a job. Groq writes for everyone; Claude (Anthropic) writes for Pro accounts. */
    GROQ_API_KEY: optional(z.string().min(1)),
    /** The Groq model for the standard engine. It must support strict structured output. */
    GROQ_MODEL: optional(z.string().min(1)).transform((v) => v ?? "openai/gpt-oss-120b"),
    /** Standard-engine runs per day across all accounts: Groq's free plan has a daily token allowance. */
    GROQ_DAILY_LIMIT: optional(z.coerce.number().int().min(1)).transform((v) => v ?? DEFAULT_GROQ_DAILY_LIMIT),
    /** Claude for Pro accounts. Without a key, Pro accounts are tailored by the standard engine instead. */
    ANTHROPIC_API_KEY: optional(z.string().min(1)),
    /** The Claude model tailoring runs on. A smaller model is faster and cheaper (e.g. claude-sonnet-5-5). */
    ANTHROPIC_MODEL: optional(z.string().min(1)).transform((v) => v ?? "claude-opus-5-5"),
    /**
     * Paystack secret key (sk_live_... or sk_test_...). Without it, checkouts are switched off and the pricing page
     * says so. The same key checks webhook signatures.
     */
    PAYSTACK_SECRET_KEY: optional(z.string().trim()),
    /** "true" turns on the one-tap demo on the sign-in page and the daily demo reset. Off unless set. */
    DEMO_ENABLED: optional(z.enum(["true", "false"])).transform((v) => v === "true"),
    /** Where privacy requests and support questions go; shown on the privacy policy. */
    SUPPORT_EMAIL: optional(z.email()),
    ADMIN_EMAILS: optional(z.string()).transform((raw) =>
      (raw ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  })
  .superRefine((env, ctx) => {
    // Outside production password-reset emails are printed to the server console instead of sent,
    // so local runs work without a Resend account. Production must be able to send mail.
    if (env.NODE_ENV === "production" && !env.AUTH_RESEND_KEY) {
      ctx.addIssue({ code: "custom", path: ["AUTH_RESEND_KEY"], message: "Required in production" });
    }
    // Enquiries (and, module by module, the rest) are served by the API, so production cannot run without it.
    if (env.NODE_ENV === "production" && (!env.API_URL || !env.INTERNAL_API_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["API_URL"],
        message: "API_URL and INTERNAL_API_SECRET are required in production",
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Pure parser, exported for tests. Throws one readable error listing every problem. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // Upstash connected through Vercel's Storage tab injects KV_REST_API_* instead of UPSTASH_REDIS_REST_*.
  const parsed = EnvSchema.safeParse({
    ...source,
    UPSTASH_REDIS_REST_URL: source.UPSTASH_REDIS_REST_URL || source.KV_REST_API_URL,
    UPSTASH_REDIS_REST_TOKEN: source.UPSTASH_REDIS_REST_TOKEN || source.KV_REST_API_TOKEN,
    DATABASE_URL: source.DATABASE_URL || source.POSTGRES_URL,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}\nSee .env.example.`);
  }
  return {
    ...parsed.data,
    PAYSTACK_SECRET_KEY: usablePaystackKey(parsed.data.NODE_ENV, parsed.data.PAYSTACK_SECRET_KEY),
  };
}

/**
 * The Paystack key, or undefined when it cannot be used: malformed, or a test key in production (which would take
 * "payments" that never reach the bank). Unlike other settings this switches payments off instead of stopping the
 * whole site, so a typo in one key never takes every page down. Logged loudly so it is noticed.
 */
export function usablePaystackKey(nodeEnv: string, key: string | undefined): string | undefined {
  if (!key) return undefined;
  if (!/^sk_(live|test)_[A-Za-z0-9]+$/.test(key)) {
    console.error("[env] PAYSTACK_SECRET_KEY does not look like a Paystack secret key; payments are OFF");
    return undefined;
  }
  if (nodeEnv === "production" && key.startsWith("sk_test_")) {
    console.error("[env] PAYSTACK_SECRET_KEY is a test key in production; payments are OFF. Use sk_live_.");
    return undefined;
  }
  return key;
}

let cached: Env | undefined;

/** Validated server environment. Parsed lazily so `next build` can run without secrets. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Paystack checkouts are on when a secret key is set. */
export function paymentsEnabled(): boolean {
  return Boolean(env().PAYSTACK_SECRET_KEY);
}

export function isAdminEmail(email: string): boolean {
  return env().ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

/** Local development without a Resend key: reset emails are printed to the server console. */
export function usesConsoleMail(): boolean {
  const e = env();
  return e.NODE_ENV !== "production" && !e.AUTH_RESEND_KEY;
}

/**
 * Public base URL for absolute links (metadataBase, sitemap, OG). Validated on its own because it is
 * needed at build time, when the server secrets checked by `env()` may be absent.
 */
export function publicSiteUrl(): URL {
  const parsed = z.url().safeParse(process.env.NEXT_PUBLIC_SITE_URL);
  return new URL(parsed.success ? parsed.data : "http://localhost:3000");
}
