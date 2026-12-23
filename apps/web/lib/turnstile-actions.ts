/**
 * One name per form that carries the bot check. The widget stamps it into the token and the server compares it, so a
 * token collected on one form can't be spent on another. Letters, numbers, `-` and `_` only, 32 at most.
 */
export const TURNSTILE_ACTIONS = [
  "login",
  "signup",
  "signup-recruiter",
  "forgot-password",
  "reset-password",
  "onboarding",
  "onboarding-recruiter",
  "admin-login",
  "admin-code",
  "admin-setup",
  "admin-forgot",
  "admin-invite",
  "admin-reset",
] as const;

export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[number];
