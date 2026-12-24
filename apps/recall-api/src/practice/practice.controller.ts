import { Body, Controller, Get, Inject, Param, Post, Query, Res } from "@nestjs/common";
import type { FeedbackLine } from "@dosinex/recall";
import type { Response } from "express";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { inLines } from "../stream.js";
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
    await inLines<FeedbackLine>(res, async (send) => ({
      done: await this.practices.answer(me, readId(id), body, (part) => send({ part })),
    }));
  }
  @Post("answers/:id/save") save(@Me() me: Account, @Param("id") id: string) {
    return this.practices.save(me, readId(id));
  }
}
