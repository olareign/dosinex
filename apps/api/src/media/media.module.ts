import { Controller, Get, Headers, HttpException, Inject, Module, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { verifyTicket } from "@dosinex/shared/tickets";
import type { Request, Response } from "express";
import { AppConfig } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { anthropicClient, snapshotFlags, transcribe } from "./media-ai.js";
import { MAX_RECORDING, MediaService, parseRange } from "./media.service.js";

/*
 * POST /v1/media           the browser uploads a recording or snapshot (ticket in X-Ticket, bytes as the body)
 * GET  /v1/media/:id?t=..  the browser plays a stored recording or shows a snapshot (ticket in the query, so a
 *                          <video> or <img> can use it; it lasts 15 minutes and opens that one file only)
 * Tickets are signed by the web server after it has checked who is asking (packages/shared/src/tickets.ts).
 */

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the body up to `max` bytes; more than that is refused without reading the rest. */
function readBody(req: Request, max: number): Promise<Buffer | "too-large"> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > max) {
        req.destroy();
        resolve("too-large");
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

@Controller("v1/media")
export class MediaController {
  private readonly media: MediaService;
  constructor(
    @Inject(DB) db: Db,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {
    this.media = new MediaService(db);
  }

  @Post()
  async upload(
    @Req() req: Request,
    @Headers("x-ticket") ticket: string | undefined,
    @Headers("content-type") type: string | undefined,
    @Query("seconds") seconds: string | undefined,
  ) {
    const t = verifyTicket(ticket, "media-put", this.config.env.INTERNAL_API_SECRET);
    if (!t || !ID.test(t.id)) throw new HttpException("This upload link has expired. Try again.", 401);
    const body = await readBody(req, MAX_RECORDING + 1);
    if (body === "too-large") throw new HttpException("The upload is too large", 413);
    const out = await this.media.store(t.id, t.scope, type ?? "", body, Number(seconds ?? 0));
    if ("refused" in out) throw new HttpException(out.refused, out.status);
    void this.afterUpload(out.id, t.scope, type ?? "", body);
    return out;
  }

  /** Transcripts and snapshot notes, when their keys are set. Failures are logged and change nothing else. */
  private async afterUpload(id: string, scope: string, mime: string, bytes: Buffer) {
    const { GROQ_API_KEY, ANTHROPIC_API_KEY } = this.config.env;
    try {
      if (scope.startsWith("recording:") && GROQ_API_KEY) {
        const text = await transcribe(GROQ_API_KEY, mime.split(";")[0]!, bytes);
        if (text) await this.media.setTranscript(id, text, "whisper");
      } else if (scope === "camera" && ANTHROPIC_API_KEY) {
        const flags = await snapshotFlags(anthropicClient(ANTHROPIC_API_KEY), mime.split(";")[0]!, bytes);
        if (flags) await this.media.setFlags(id, flags);
      }
    } catch (err) {
      console.error("[media] after-upload step failed:", err instanceof Error ? err.message : err);
    }
  }

  @Get(":id")
  async get(
    @Param("id") id: string,
    @Query("t") ticket: string | undefined,
    @Headers("range") range: string | undefined,
    @Res() res: Response,
  ) {
    const t = verifyTicket(ticket, "media-get", this.config.env.INTERNAL_API_SECRET);
    if (!t || t.id !== id || !ID.test(id)) throw new HttpException("This link has expired. Reload the page.", 401);
    const m = await this.media.read(id);
    if (!m) throw new HttpException("Not found", 404);
    const size = m.bytes.byteLength;
    res.setHeader("Content-Type", m.mime);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "private, max-age=600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    const r = parseRange(range, size);
    if (r === "bad") {
      res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
      return;
    }
    if (r) {
      res.status(206).setHeader("Content-Range", `bytes ${r.start}-${r.end}/${size}`);
      res.setHeader("Content-Length", String(r.end - r.start + 1));
      res.end(m.bytes.subarray(r.start, r.end + 1));
      return;
    }
    res.setHeader("Content-Length", String(size));
    res.end(m.bytes);
  }
}

@Module({ controllers: [MediaController] })
export class MediaModule {}
