import { createHmac, generateKeyPairSync } from "node:crypto";
import Provider, { errors, interactionPolicy } from "oidc-provider";
import type { Database } from "../database/database.js";
import { mayDescribe, mayReceive } from "./apps.js";
import { RecordStore } from "./record-store.js";

/** The only thing a connected app may do. */
export const SCOPE = "career:add";
const MINUTE = 60;
const DAY = 86_400;
export const ASK_MINUTES = 20;
const ACCESS_MINUTES = 30;
const IDLE_DAYS = 30;

type Options = {
  db: Database;
  /** This API's public address: the issuer, exactly as AI apps see it. */
  issuer: string;
  web: string;
  secret: string;
  mayEnter: (accountId: string) => Promise<boolean>;
};

/**
 * OAuth 2.1 sign-in for AI apps, by oidc-provider. Everything we do not use is off. Tokens are random and looked up in
 * the database on every call, so removing a connection works at once.
 */
export function makeProvider({ db, issuer, web, secret, mayEnter }: Options): Provider {
  const resource = `${issuer}/mcp`;
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  // Someone else may be at the keyboard, so every request asks the person signed in to Recall now, never a memory of
  // who said yes before.
  const policy = interactionPolicy.base();
  policy
    .get("login")!
    .checks.add(
      new interactionPolicy.Check("always_ask", "the person must say yes each time", (ctx) => !ctx.oidc.result?.login),
    );

  const provider = new Provider(issuer, {
    adapter: (model: string) => new RecordStore(db, model),
    // The library needs a key for ID tokens. We never issue one, so the key need not outlive this process.
    jwks: { keys: [{ ...privateKey.export({ format: "jwk" }), alg: "ES256", use: "sig" }] },
    cookies: {
      keys: [createHmac("sha256", secret).update("recall-connect-cookies").digest("hex")],
      names: { session: "_recall_ai", interaction: "_recall_ai_ask", resume: "_recall_ai_back" },
    },
    clientDefaults: { id_token_signed_response_alg: "ES256", token_endpoint_auth_method: "none" },
    clientAuthMethods: ["none"],
    responseTypes: ["code"],
    scopes: [],
    claims: {},
    routes: {
      authorization: "/oauth/authorize",
      token: "/oauth/token",
      registration: "/oauth/register",
      revocation: "/oauth/revoke",
      jwks: "/oauth/jwks",
      end_session: "/oauth/end",
    },
    interactions: { policy, url: (_ctx, ask) => `/oauth/ask/${ask.uid}` },
    pkce: { required: () => true },
    features: {
      devInteractions: { enabled: false },
      userinfo: { enabled: false },
      dPoP: { enabled: false },
      pushedAuthorizationRequests: { enabled: false },
      rpInitiatedLogout: { enabled: false },
      revocation: { enabled: true },
      registration: { enabled: true, issueRegistrationAccessToken: false },
      clientIdMetadataDocument: {
        enabled: true,
        ack: "draft-03",
        allowFetch: async (_ctx, clientId) => mayDescribe(clientId),
        allowClient: async (_ctx, client) => mayReceive(client.redirectUris),
      },
      resourceIndicators: {
        enabled: true,
        defaultResource: async () => resource,
        getResourceServerInfo: async (_ctx, asked) => {
          if (asked !== resource) throw new errors.InvalidTarget();
          return {
            scope: SCOPE,
            audience: resource,
            accessTokenFormat: "opaque",
            accessTokenTTL: ACCESS_MINUTES * MINUTE,
          };
        },
      },
    },
    findAccount: async (_ctx, id) =>
      (await mayEnter(id)) ? { accountId: id, claims: async () => ({ sub: id }) } : undefined,
    loadExistingGrant: async (ctx) => {
      const grantId = ctx.oidc.result?.consent?.grantId;
      return grantId ? ctx.oidc.provider.Grant.find(grantId) : undefined;
    },
    issueRefreshToken: async (_ctx, client) => client.grantTypeAllowed("refresh_token"),
    expiresWithSession: async () => false,
    rotateRefreshToken: true,
    // An app that hands back any token is disconnecting.
    revokeGrantPolicy: () => true,
    ttl: {
      AccessToken: ACCESS_MINUTES * MINUTE,
      AuthorizationCode: MINUTE,
      RefreshToken: IDLE_DAYS * DAY,
      Interaction: ASK_MINUTES * MINUTE,
      Session: ASK_MINUTES * MINUTE,
      Grant: 365 * DAY,
      IdToken: MINUTE,
    },
    // The person is in a browser here, so the explanation is a page in Recall. Apps get JSON elsewhere.
    renderError: async (ctx) => {
      ctx.status = 303;
      ctx.redirect(`${web}/connect?problem=1`);
    },
  });
  // Our host ends TLS in front of us. The controller sets these headers itself, from the settings.
  provider.proxy = true;
  provider.use(async (ctx, next) => {
    await next();
    if (ctx.oidc?.route === "discovery") (ctx.body as Record<string, unknown>).scopes_supported = [SCOPE];
    // The library's own sign-in ends as soon as the code is given, so nothing is remembered in this browser.
    if (ctx.oidc?.route === "resume" && ctx.oidc.session) await ctx.oidc.session.destroy();
  });
  // Only the kind of failure: the details could hold a code or a token.
  provider.on("server_error", (_ctx, err) => console.error("[connect] failed:", err.name));
  return provider;
}
