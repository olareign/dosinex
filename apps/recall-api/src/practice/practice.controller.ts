import { Body, Controller, Get, Inject, Param, Post, Query, Res } from "@nestjs/common";
import type { FeedbackLine } from "@dosinex/recall";
import type { Response } from "express";
import { type Account, Me } from "../auth/auth.js";
import { problemFrom, readId } from "../problem.js";
import { PracticeService } from "./practice.service.js";

@Controller("v1")
export class PracticeController {
  constructor(@Inject(PracticeService) private readonly practices: PracticeService) {}
  @Get("practices") list(@Me() me: Account, @Query("page") page?: string) {
    const n = Number(page);
    return this.practices.list(me, Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1);
  }
  @Post("practices") create(@Me() me: Account, @Body() body: unknown) {
    return this.practices.create(me, body);
  }
  @Get("practices/:id") get(@Me() me: Account, @Param("id") id: string) {
    return this.practices.get(me, readId(id));
  }
  @Post("practices/:id/finish") finish(@Me() me: Account, @Param("id") id: string) {
    return this.practices.finish(me, readId(id));
  }
  @Post("questions/:id/answers") answer(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.practices.answer(me, readId(id), body);
  }
  /** The same as above, one JSON line at a time, so the first words of feedback show while the rest is written. */
  @Post("questions/:id/answers/live") async live(
    @Me() me: Account,
    @Param("id") id: string,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    const send = (line: FeedbackLine) => {
      if (!res.headersSent)
        res.writeHead(200, {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store, no-transform",
          "X-Accel-Buffering": "no",
        });
      // Someone who left the page still gets their answer saved; there is just nobody to write to.
      if (!res.destroyed) res.write(`${JSON.stringify(line)}\n`);
    };
    try {
      send({ done: await this.practices.answer(me, readId(id), body, (part) => send({ part })) });
      res.end();
    } catch (err) {
      // Before the first line this is an ordinary failure with its own status.
      if (!res.headersSent) throw err;
      send({ problem: problemFrom(err).body });
      res.end();
    }
  }
  @Post("answers/:id/save") save(@Me() me: Account, @Param("id") id: string) {
    return this.practices.save(me, readId(id));
  }
}
