import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { PassesService } from "./passes.service.js";

@Controller("v1/plan")
export class PassesController {
  constructor(@Inject(PassesService) private readonly passes: PassesService) {}
  @Get() plan(@Me() me: Account) {
    return this.passes.plan(me);
  }
  @Get("payments") payments(@Me() me: Account, @Query() query: unknown) {
    return this.passes.mine(me, query);
  }
  @Get("payments/:reference") receipt(@Me() me: Account, @Param("reference") reference: string) {
    return this.passes.receipt(me, reference);
  }
  @Post("buy") @HttpCode(200) buy(@Me() me: Account, @Body() body: unknown) {
    return this.passes.buy(me, body);
  }
  @Post("settle") @HttpCode(200) settle(@Me() me: Account, @Body() body: unknown) {
    return this.passes.settleMine(me, body);
  }
}
