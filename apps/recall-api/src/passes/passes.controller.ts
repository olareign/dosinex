import { Body, Controller, Get, HttpCode, Inject, Post } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { PassesService } from "./passes.service.js";

@Controller("v1/plan")
export class PassesController {
  constructor(@Inject(PassesService) private readonly passes: PassesService) {}
  @Get() plan(@Me() me: Account) {
    return this.passes.plan(me);
  }
  @Post("buy") @HttpCode(200) buy(@Me() me: Account, @Body() body: unknown) {
    return this.passes.buy(me, body);
  }
  @Post("settle") @HttpCode(200) settle(@Me() me: Account, @Body() body: unknown) {
    return this.passes.settleMine(me, body);
  }
}
