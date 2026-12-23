import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { CuesService } from "./cues.service.js";

@Controller("v1/cues")
export class CuesController {
  constructor(@Inject(CuesService) private readonly cues: CuesService) {}
  @Get() list(@Me() me: Account, @Query("search") search?: unknown) {
    return this.cues.list(me, typeof search === "string" ? search : "");
  }
  @Post() make(@Me() me: Account, @Body() body: unknown) {
    return this.cues.fromItem(me, body);
  }
  @Patch(":id") edit(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.cues.edit(me, readId(id), body);
  }
  @Delete(":id") @HttpCode(204) remove(@Me() me: Account, @Param("id") id: string) {
    return this.cues.remove(me, readId(id));
  }
}
