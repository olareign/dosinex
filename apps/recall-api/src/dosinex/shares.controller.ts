import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Query } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { SharesService } from "./shares.service.js";

@Controller("v1/dosinex")
export class SharesController {
  constructor(@Inject(SharesService) private readonly shares: SharesService) {}
  @Get("cvs") cvs(@Me() me: Account) {
    return this.shares.cvs(me);
  }
  @Get("shares") list(@Me() me: Account) {
    return this.shares.shares(me);
  }
  @Post("shares") share(@Me() me: Account, @Body() body: unknown) {
    return this.shares.share(me, body);
  }
  @Post("page") page(@Me() me: Account, @Body() body: unknown) {
    return this.shares.page(me, body);
  }
  @Post("shares/:id/refresh") refresh(@Me() me: Account, @Param("id") id: string) {
    return this.shares.refresh(me, readId(id));
  }
  @Delete("shares/:id") @HttpCode(204) stop(
    @Me() me: Account,
    @Param("id") id: string,
    @Query("forget") forget?: string,
  ) {
    return this.shares.stop(me, readId(id), forget === "true");
  }
}
