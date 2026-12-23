/*
 * Signing in to Dosinex Recall with a Dosinex account. Recall sends the person to /api/recall/open with a random
 * `state`; if they are signed in here they go straight back with a one-use pass, otherwise they sign in first and this
 * cookie remembers where they were going.
 */
export const AFTER_LOGIN = "dx_after_login";
const STATE = /^[A-Za-z0-9_-]{20,100}$/;
export const isRecallState = (state: unknown): state is string => typeof state === "string" && STATE.test(state);
export const recallOpenPath = (state: string) => `/api/recall/open?state=${state}`;

/** The only place the cookie can send anyone: our own hand-over route. Anything else is ignored. */
export function recallReturn(value: string | undefined): string | null {
  const state = value?.startsWith("/api/recall/open?state=") ? value.slice("/api/recall/open?state=".length) : null;
  return isRecallState(state) ? recallOpenPath(state) : null;
}
