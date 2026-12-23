import { All, Body, Controller, Get, Inject, Param, Post, Query, Req, Res } from "@nestjs/common";
import { SkipThrottle, ThrottlerStorage } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { ForAiApps } from "../auth/auth.js";
import { ENV, type Env } from "../config/config.js";
import { notFound } from "../problem.js";
import { Registration } from "./apps.js";
import { CareerTools } from "./career-tools.js";
import { ConnectService } from "./connect.service.js";
import { SCOPE } from "./provider.js";

const METADATA = "/.well-known/oauth-protected-resource";
/** The longest text we take, when every character needs escaping. */
const MAX_BYTES = 400_000;
const APP_PAGES = new Set(["https://claude.ai", "https://claude.com", "https://chatgpt.com"]);

/** The only part of this API that is open to the internet: the MCP server, and sign-in for the apps that use it. */
@Controller()
export class AiAppsController {
  constructor(
    @Inject(ConnectService) private readonly connect: ConnectService,
    @Inject(CareerTools) private readonly tools: CareerTools,
    @Inject(ENV) private readonly env: Env,
    @Inject(ThrottlerStorage) private readonly counts: ThrottlerStorage,
  ) {}

  // ── The MCP server ────────────────────────────────────────────────────────

  @ForAiApps() @SkipThrottle() @All("mcp") async mcp(@Req() req: Request, @Res() res: Response) {
    await this.open();
    const origin = req.headers.origin;
    if (origin !== undefined && !APP_PAGES.has(origin)) return refuse(res, 403, "This page may not connect to Recall.");
    const given = /^Bearer (\S{20,200})$/.exec(req.headers.authorization ?? "")?.[1];
    const caller = given ? await this.connect.caller(given) : null;
    if (!given || !caller) {
      const reason = req.headers.authorization === undefined ? "" : 'error="invalid_token", ';
      res.setHeader(
        "WWW-Authenticate",
        `Bearer ${reason}resource_metadata="${this.env.RECALL_API_PUBLIC_URL}${METADATA}/mcp", scope="${SCOPE}"`,
      );
      return refuse(res, 401, "Connect this app to Recall again.");
    }
    // Per connection and per person, so many connected apps do not add up to more.
    for (const key of [`connection:${caller.connectionId}`, `person:${caller.me.id}`]) {
      const { isBlocked, timeToBlockExpire } = await this.counts.increment(
        key,
        60_000,
        this.env.RATE_LIMIT,
        60_000,
        "mcp",
      );
      if (!isBlocked) continue;
      res.setHeader("Retry-After", String(Math.max(1, timeToBlockExpire)));
      return refuse(res, 429, "That was a lot at once. Wait a minute, then try again.");
    }
    if (Number(req.headers["content-length"] ?? 0) > MAX_BYTES) return refuse(res, 413, "That is too big to send.");
    const auth = { token: given, clientId: caller.connectionId, scopes: [SCOPE], extra: { caller } };
    await this.tools.handle(Object.assign(req, { auth }), res, req.body);
  }

  @ForAiApps() @Get([METADATA, `${METADATA}/mcp`]) async resource() {
    await this.open();
    return {
      resource: this.connect.resource,
      authorization_servers: [this.env.RECALL_API_PUBLIC_URL],
      scopes_supported: [SCOPE],
      bearer_methods_supported: ["header"],
      resource_name: "Dosinex Recall",
    };
  }

  // ── Sign-in, by the library ───────────────────────────────────────────────

  @ForAiApps() @Get("oauth/authorize") async authorize(@Req() req: Request, @Res() res: Response) {
    const asked = new URL(req.url, "http://recall.invalid");
    // There is one permission, so an app that asks for more, or for none, is offered that one.
    asked.searchParams.set("scope", SCOPE);
    // We always ask the person, whatever the app prefers. "none" means "do not ask", which the library refuses.
    if (asked.searchParams.get("prompt") !== "none") asked.searchParams.delete("prompt");
    req.url = asked.pathname + asked.search;
    await this.library(req, res);
  }
  @ForAiApps() @Post("oauth/register") async register(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    await this.open();
    const wanted = Registration.safeParse(body);
    if (!wanted.success)
      return void res
        .status(400)
        .json({ error: "invalid_redirect_uri", error_description: "This app cannot connect to Recall" });
    req.body = wanted.data;
    await this.library(req, res);
  }
  @ForAiApps() @Get(["oauth/authorize/:uid", "oauth/jwks", ".well-known/oauth-authorization-server"]) pages(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.library(req, res);
  }
  @ForAiApps() @Post(["oauth/token", "oauth/revoke"]) tokens(@Req() req: Request, @Res() res: Response) {
    return this.library(req, res);
  }

  /** The library sends the browser here; Recall's web app asks the person. */
  @ForAiApps() @Get("oauth/ask/:uid") async ask(@Param("uid") uid: string, @Res() res: Response) {
    await this.open();
    res.redirect(303, this.connect.askPage(uid));
  }
  @ForAiApps() @Get("oauth/ask/:uid/done") async done(
    @Param("uid") uid: string,
    @Query("ticket") ticket: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.open();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    await this.connect.finish(uid, ticket, this.behindOurHost(req), res);
  }

  /** While an admin has this switched off, or it is not set up, there is nothing here. */
  private async open() {
    if (!(await this.connect.isOpen())) throw notFound();
  }
  private async library(req: Request, res: Response) {
    await this.open();
    await this.connect.provider!.callback()(this.behindOurHost(req), res);
  }
  /** Addresses the library builds come from the settings, never from what the visitor sent. */
  private behindOurHost(req: Request): Request {
    const { protocol, host } = new URL(this.env.RECALL_API_PUBLIC_URL!);
    req.headers["x-forwarded-proto"] = protocol.slice(0, -1);
    req.headers["x-forwarded-host"] = host;
    return req;
  }
}

function refuse(res: Response, status: number, message: string): void {
  res.status(status).json({ jsonrpc: "2.0", error: { code: -32_000, message }, id: null });
}
