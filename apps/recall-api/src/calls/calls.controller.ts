import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Query, Res } from "@nestjs/common";
import type { HelpLine } from "@dosinex/recall";
import type { Response } from "express";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { inLines } from "../stream.js";
import { CallsService } from "./calls.service.js";

@Controller("v1/calls")
export class CallsController {
  constructor(@Inject(CallsService) private readonly calls: CallsService) {}
  @Get() list(@Me() me: Account, @Query("page") page?: string) {
    const n = Number(page);
    return this.calls.list(me, Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1);
  }
  @Post() start(@Me() me: Account, @Body() body: unknown) {
    return this.calls.start(me, body);
  }
  @Get(":id") get(@Me() me: Account, @Param("id") id: string) {
    return this.calls.get(me, readId(id));
  }
  /** One JSON line at a time, so the first reminders show while the rest is written. */
  @Post(":id/help") help(@Me() me: Account, @Param("id") id: string, @Body() body: unknown, @Res() res: Response) {
    return inLines<HelpLine>(res, async (send) => ({
      done: await this.calls.help(me, readId(id), body, (part) => send({ part })),
    }));
  }
  @Post(":id/beat") @HttpCode(200) beat(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.calls.beat(me, readId(id), body);
  }
  @Post(":id/end") end(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.calls.end(me, readId(id), body);
  }
  @Post(":id/practice") practise(@Me() me: Account, @Param("id") id: string) {
    return this.calls.practise(me, readId(id));
  }
  @Delete(":id") @HttpCode(204) remove(@Me() me: Account, @Param("id") id: string) {
    return this.calls.remove(me, readId(id));
  }
}
