import { z } from "zod";

/*
 * The AI apps that may connect. Only addresses belonging to Claude and ChatGPT, or an app on the person's own computer
 * (Claude Code and Codex), can receive a sign-in code. So a stranger cannot register a look-alike that collects them.
 * Checked against the vendors' published client documents in December 2026.
 */

const CLIENT_DOCUMENTS = new Set(["claude.ai", "claude.com", "chatgpt.com"]);
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

const parse = (address: string) => URL.parse(address);
export const onThisComputer = (address: string): boolean => {
  const u = parse(address);
  return u !== null && u.protocol === "http:" && LOOPBACK.has(u.hostname);
};

/** Whose page a sign-in code would go to, or null when it is not one we accept. */
function owner(address: string): "Claude" | "ChatGPT" | "computer" | null {
  const u = parse(address);
  if (!u || u.username || u.password || u.hash) return null;
  if (onThisComputer(address)) return "computer";
  if (u.protocol !== "https:" || u.port || u.search) return null;
  if ((u.hostname === "claude.ai" || u.hostname === "claude.com") && u.pathname === "/api/mcp/auth_callback")
    return "Claude";
  if (
    u.hostname === "chatgpt.com" &&
    (u.pathname === "/connector_platform_oauth_redirect" || /^\/connector\/oauth\/[\w-]{1,100}$/.test(u.pathname))
  )
    return "ChatGPT";
  return null;
}

export const mayReceive = (addresses: readonly string[] | undefined): boolean =>
  !!addresses?.length && addresses.every((a) => owner(a) !== null);
/** An app that describes itself at an address on its maker's site. Nothing else is ever fetched. */
export const mayDescribe = (clientId: string): boolean => {
  const u = parse(clientId);
  return u !== null && u.protocol === "https:" && !u.port && CLIENT_DOCUMENTS.has(u.hostname);
};

/** What to call the app. A web app is named by where the code goes, never by what it calls itself. */
export function nameOf(returnsTo: string, says: string | undefined): string {
  const who = owner(returnsTo);
  if (who === "Claude" || who === "ChatGPT") return who;
  return cleanName(says) || "An app on your computer";
}
const cleanName = (says: string | undefined) =>
  (says ?? "")
    .replace(/[^\p{L}\p{N} ._()-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);

/** What an app may say when it registers itself. Everything else in the request is dropped. */
export const Registration = z
  .object({ client_name: z.string().max(200).optional(), redirect_uris: z.array(z.string().max(500)).min(1).max(5) })
  .refine((r) => mayReceive(r.redirect_uris))
  .transform((r) => ({
    client_name: cleanName(r.client_name) || "AI app",
    redirect_uris: r.redirect_uris,
    // Lets an app on the person's computer use whichever port is free, as RFC 8252 asks.
    application_type: r.redirect_uris.some(onThisComputer) ? "native" : "web",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  }));
