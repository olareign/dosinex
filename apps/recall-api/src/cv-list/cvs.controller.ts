import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { CvsService } from "./cvs.service.js";

@Controller("v1/cvs")
export class CvsController {
  constructor(@Inject(CvsService) private readonly cvs: CvsService) {}

  @Get() list(@Me() me: Account) {
    return this.cvs.list(me);
  }
  @Get("details") lastDetails(@Me() me: Account) {
    return this.cvs.lastDetails(me);
  }
  @Put("details") @HttpCode(204) keepDetails(@Me() me: Account, @Body() body: unknown) {
    return this.cvs.keepDetails(me, body);
  }
  @Post(":id/topics") @HttpCode(200) topics(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.cvs.topics(me, readId(id), body);
  }
  @Get(":id/brief") brief(@Me() me: Account, @Param("id") id: string) {
    return this.cvs.brief(me, readId(id));
  }
  @Get(":id/text") text(@Me() me: Account, @Param("id") id: string) {
    return this.cvs.text(me, readId(id));
  }
  @Post() save(@Me() me: Account, @Body() body: unknown) {
    return this.cvs.save(me, body);
  }
  @Delete(":id") @HttpCode(204) remove(@Me() me: Account, @Param("id") id: string) {
    return this.cvs.remove(me, readId(id));
  }
}
