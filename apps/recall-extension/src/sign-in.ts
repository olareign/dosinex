import { redeem } from "./api";
import { saveLink } from "./store";

export type SignedIn = { ok: true } | { ok: false; message: string };
/** Closing the window is a choice, not a fault. */
const LEFT = "You are not signed in. Nothing was shared.";
const AGAIN = "That sign-in did not finish. Please try again.";

const url64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const random = () => url64(crypto.getRandomValues(new Uint8Array(32)));

export function browserName(agent: string): string {
  const browser = /\bEdg\//.test(agent) ? "Edge" : "Chrome";
  const on = /\bMac/.test(agent)
    ? "Mac"
    : /Windows/.test(agent)
      ? "Windows"
      : /CrOS/.test(agent)
        ? "ChromeOS"
        : "Linux";
  return `${browser} on ${on}`;
}

/** Reads what the approval page sent back. The state proves it answers this ask and no other. */
export function readReturn(
  address: string | undefined,
  home: string,
  state: string,
): { code: string } | { left: boolean } {
  if (!address) return { left: true };
  const url = new URL(address);
  if (url.origin + url.pathname !== home || url.searchParams.get("state") !== state) return { left: false };
  if (url.searchParams.has("error")) return { left: true };
  const code = url.searchParams.get("code");
  return code ? { code } : { left: false };
}

/**
 * Opens Recall's approval page, and swaps the one-use code it gives for a token (OAuth's code with PKCE). It runs in
 * the background, so it finishes even if the panel is closed.
 */
export async function signIn(): Promise<SignedIn> {
  const verifier = random();
  const state = random();
  const challenge = url64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const ask = new URLSearchParams({
    extension: chrome.runtime.id,
    challenge,
    state,
    browser: browserName(navigator.userAgent),
  });
  let address: string | undefined;
  try {
    address = await chrome.identity.launchWebAuthFlow({
      url: `${__RECALL_URL__}/connect-extension?${ask}`,
      interactive: true,
    });
  } catch (err) {
    const failed = /could not be loaded/i.test(err instanceof Error ? err.message : "");
    return {
      ok: false,
      message: failed ? "Recall's sign-in page did not open. Check your connection and try again." : LEFT,
    };
  }
  const back = readReturn(address, chrome.identity.getRedirectURL("recall"), state);
  if (!("code" in back)) return { ok: false, message: back.left ? LEFT : AGAIN };
  const r = await redeem(back.code, verifier);
  if (r.ok) {
    await saveLink(r.data);
    return { ok: true };
  }
  return {
    ok: false,
    message:
      r.why === "signed-out" ? AGAIN : r.why === "offline" ? "You are offline. Connect and try again." : r.message,
  };
}
