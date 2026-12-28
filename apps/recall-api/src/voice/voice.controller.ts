import { Body, Controller, Get, Inject, Param, Post, Res } from "@nestjs/common";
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
  @Post("voice/listen") async listen(@Me() me: Account, @Body() body: unknown): Promise<{ pass: ListenPass }> {
    return { pass: await this.voice.listen(me, body) };
  }
  /** The question as sound. 204 means: let the browser read it out. */
  @Get("questions/:id/voice") async speak(@Me() me: Account, @Param("id") id: string, @Res() res: Response) {
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    await this.play(res, await this.voice.speak(me, readId(id), gone.signal));
  }
  /** The interviewer in the sample call. */
  @Get("voice/sample/:line") async sample(@Me() me: Account, @Param("line") line: string, @Res() res: Response) {
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    await this.play(res, await this.voice.sample(me, /^\d$/.test(line) ? Number(line) : -1, gone.signal));
  }
  private async play(res: Response, sound: ReadableStream<Uint8Array> | null): Promise<void> {
    if (!sound) return void res.status(204).end();
    res.setHeader("Content-Type", "audio/mpeg");
    // These words never change, so its sound is made once for each person's browser.
    res.setHeader("Cache-Control", "private, max-age=86400, immutable");
    await pipeline(Readable.fromWeb(sound as Parameters<typeof Readable.fromWeb>[0]), res).catch(() => res.destroy());
  }
}
