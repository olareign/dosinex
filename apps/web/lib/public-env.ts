/**
 * Values the browser may see. Next inlines NEXT_PUBLIC_* at build time, so they are read in one place only.
 * The Turnstile site key is public by design; the secret stays server-side in env().TURNSTILE_SECRET_KEY.
 */
export const TURNSTILE_SITE_KEY: string | undefined = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined;
