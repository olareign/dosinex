import { Controller, Get, Inject, Param, Post, Res } from "@nestjs/common";
import type { ListenPass } from "@dosinex/recall";
import type { Response } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { VoiceService } from "./voice.service.js";

@Controller("v1")
export class VoiceController {
  constructor(@Inject(VoiceService) private readonly voice: VoiceService) {}
  @Post("voice/listen") async listen(@Me() me: Account): Promise<{ pass: ListenPass }> {
    return { pass: await this.voice.listen(me) };
  }
  /** The question as sound. 204 means: let the browser read it out. */
  @Get("questions/:id/voice") async speak(@Me() me: Account, @Param("id") id: string, @Res() res: Response) {
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    const sound = await this.voice.speak(me, readId(id), gone.signal);
    if (!sound) return void res.status(204).end();
    res.setHeader("Content-Type", "audio/mpeg");
    // A question never changes, so its sound is made once for each person's browser.
    res.setHeader("Cache-Control", "private, max-age=86400, immutable");
    await pipeline(Readable.fromWeb(sound as Parameters<typeof Readable.fromWeb>[0]), res).catch(() => res.destroy());
  }
}
