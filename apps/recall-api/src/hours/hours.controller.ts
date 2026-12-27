import { Body, Controller, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { type Account, BeforeSignIn, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { HoursService } from "./hours.service.js";

@Controller("v1/hours")
export class HoursController {
  constructor(@Inject(HoursService) private readonly hours: HoursService) {}
  @Get() view(@Me() me: Account) {
    return this.hours.view(me);
  }
  @Post() share(@Me() me: Account, @Body() body: unknown) {
    return this.hours.share(me, body);
  }
  /** The token travels in the body, so no address with it is ever written to a log. */
  @BeforeSignIn() @Post("look") @HttpCode(200) look(@Body() body: unknown) {
    return this.hours.look(body);
  }
  @Post("accept") @HttpCode(200) accept(@Me() me: Account, @Body() body: unknown) {
    return this.hours.accept(me, body);
  }
  @Post(":id/link") @HttpCode(200) link(@Me() me: Account, @Param("id") id: string) {
    return this.hours.link(me, readId(id));
  }
  @Post(":id/email") @HttpCode(200) email(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.hours.email(me, readId(id), body);
  }
  @Post(":id/change") @HttpCode(200) change(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.hours.change(me, readId(id), body);
  }
  @Post(":id/stop") @HttpCode(200) stop(@Me() me: Account, @Param("id") id: string) {
    return this.hours.stop(me, readId(id));
  }
}
